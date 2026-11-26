// Собирает фактический расход токенов из транскрипта сессии Claude Code (*.jsonl)
// Использование: node scripts/token-usage.mjs <transcript.jsonl> [...] > TOKEN_USAGE.md
import { readFileSync } from "node:fs";

const seen = new Map(); // message.id -> запись (один ответ модели может быть записан несколькими строками)
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const m = e.message;
    if (e.type !== "assistant" || !m?.usage || !m.id) continue;
    seen.set(m.id, { ts: e.timestamp, model: m.model, u: m.usage });
  }
}

const keys = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"];
const total = Object.fromEntries(keys.map((k) => [k, 0]));
const rows = [...seen.values()].sort((a, b) => a.ts.localeCompare(b.ts));
const out = ["| # | Время (UTC) | Модель | input | cache write | cache read | output |", "|---|---|---|---|---|---|---|"];
rows.forEach((r, i) => {
  keys.forEach((k) => (total[k] += r.u[k] ?? 0));
  out.push(`| ${i + 1} | ${r.ts} | ${r.model} | ${keys.map((k) => r.u[k] ?? 0).join(" | ")} |`);
});
const sum = keys.reduce((s, k) => s + total[k], 0);
console.log(`# Лог расхода токенов\n\nИсточник: транскрипт сессии Claude Code (поле usage каждого ответа модели, дубликаты по message.id исключены).\n
Запросов к модели: ${rows.length}\n
| input | cache write | cache read | output | всего |\n|---|---|---|---|---|\n| ${keys.map((k) => total[k]).join(" | ")} | ${sum} |\n
## По запросам\n\n${out.join("\n")}`);
