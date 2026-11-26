import { Router } from "express";
import { pool } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const MATERIAL_COLUMNS = `m.id, m.slug, m.name, m.tier, m.is_starter AS "isStarter"`;

function parseSessionId(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 100) {
    throw new HttpError(400, "sessionId должен быть непустой строкой (до 100 символов)");
  }
  return value.trim();
}

function parseId(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new HttpError(400, `${field} должен быть положительным целым числом`);
  }
  return value;
}

// Стартовые материалы + открытые в сессии.
async function availableIds(sessionId: string): Promise<number[]> {
  const { rows } = await pool.query<{ id: number }>(
    `SELECT id FROM materials WHERE is_starter
     UNION SELECT material_id FROM discoveries WHERE session_id = $1
     ORDER BY id`,
    [sessionId],
  );
  return rows.map((r) => r.id);
}

export const api = Router();

api.get("/materials", async (req, res) => {
  const sessionId = parseSessionId(req.query.sessionId);
  const { rows } = await pool.query(`SELECT ${MATERIAL_COLUMNS} FROM materials m ORDER BY m.tier, m.id`);
  res.json({ materials: rows, discoveredMaterialIds: await availableIds(sessionId) });
});

api.post("/craft", async (req, res) => {
  const body = req.body ?? {};
  const sessionId = parseSessionId(body.sessionId);
  const a = parseId(body.materialAId, "materialAId");
  const b = parseId(body.materialBId, "materialBId");

  const available = new Set(await availableIds(sessionId));
  for (const id of [a, b]) {
    if (!available.has(id)) throw new HttpError(400, `Материал ${id} не существует или ещё не открыт`);
  }

  // Пары хранятся нормализованными, так что (A, B) и (B, A) дают одну строку.
  const { rows } = await pool.query(
    `SELECT ${MATERIAL_COLUMNS} FROM recipes r JOIN materials m ON m.id = r.result_material_id
     WHERE r.ingredient_a_id = $1 AND r.ingredient_b_id = $2`,
    [Math.min(a, b), Math.max(a, b)],
  );
  if (!rows.length) {
    res.json({ matched: false, message: "Комбинация не дала результата" });
    return;
  }

  const resultMaterial = rows[0];
  const inserted = await pool.query(
    `INSERT INTO discoveries (session_id, material_id) VALUES ($1, $2)
     ON CONFLICT (session_id, material_id) DO NOTHING`,
    [sessionId, resultMaterial.id],
  );
  res.json({ matched: true, isNewDiscovery: inserted.rowCount === 1, resultMaterial });
});

api.post("/reset", async (req, res) => {
  const sessionId = parseSessionId(req.body?.sessionId);
  const { rowCount } = await pool.query(`DELETE FROM discoveries WHERE session_id = $1`, [sessionId]);
  res.json({ ok: true, removed: rowCount ?? 0 });
});
