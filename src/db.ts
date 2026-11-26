import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

// SSL нужен для внешних подключений к облачному Postgres. Локальная база и внутренняя
// сеть Render (хост без точки, вида dpg-xxxx-a) работают без SSL.
const host = new URL(connectionString).hostname;
const isLocal = host === "localhost" || host === "127.0.0.1" || !host.includes(".");

export const pool = new Pool({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  max: 5,
});

export async function migrate(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS materials (
      id SERIAL PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      tier INT NOT NULL DEFAULT 1 CHECK (tier BETWEEN 1 AND 4),
      is_starter BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE TABLE IF NOT EXISTS recipes (
      id SERIAL PRIMARY KEY,
      ingredient_a_id INT NOT NULL REFERENCES materials(id),
      ingredient_b_id INT NOT NULL REFERENCES materials(id),
      result_material_id INT NOT NULL REFERENCES materials(id),
      -- пара хранится нормализованной (a <= b), поэтому уникальность не зависит от порядка
      CHECK (ingredient_a_id <= ingredient_b_id),
      UNIQUE (ingredient_a_id, ingredient_b_id)
    );
    CREATE TABLE IF NOT EXISTS discoveries (
      id SERIAL PRIMARY KEY,
      session_id TEXT NOT NULL,
      material_id INT NOT NULL REFERENCES materials(id),
      discovered_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (session_id, material_id)
    );
  `);
}
