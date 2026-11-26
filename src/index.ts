import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import { pool, migrate } from "./db";
import { seed } from "./seed";
import { api, HttpError } from "./routes";

const app = express();
const origins = (process.env.CORS_ORIGIN ?? "*").split(",").map((s) => s.trim());

app.use(cors({ origin: origins.includes("*") ? "*" : origins }));
app.use(express.json({ limit: "10kb" }));

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", db: "ok" });
});

app.use("/api", api);

app.use((_req, res) => {
  res.status(404).json({ error: "Не найдено" });
});

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Некорректный JSON в теле запроса" });
  } else {
    console.error(err);
    res.status(500).json({ error: "Внутренняя ошибка сервера" });
  }
};
app.use(onError);

const port = Number(process.env.PORT) || 3000;

migrate()
  .then(seed)
  .then(() => app.listen(port, () => console.log(`Alchemy Forge API on :${port}`)))
  .catch((e) => {
    console.error("Startup failed:", e);
    process.exit(1);
  });
