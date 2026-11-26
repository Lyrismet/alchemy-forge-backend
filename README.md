# Alchemy Forge — Backend

REST API для крафт-игры «Alchemy Forge»: игрок смешивает два материала и открывает новые.
Стек: Node.js 20+, TypeScript, Express 5, PostgreSQL (драйвер `pg`, без ORM).

Спецификация: [SPEC.md](SPEC.md) · Исходный промпт: [PROMPT.md](PROMPT.md) · Правила работы с AI: [CLAUDE.md](CLAUDE.md)

## Переменные окружения

| Переменная | Обязательна | Описание |
|---|---|---|
| `DATABASE_URL` | да | Строка подключения к PostgreSQL. Для облачных БД SSL включается автоматически |
| `PORT` | нет (3000) | Порт HTTP-сервера. На Render задаётся автоматически |
| `CORS_ORIGIN` | нет (`*`) | Адрес фронтенда, можно несколько через запятую |

## Локальный запуск

```bash
cp .env.example .env          # поправить DATABASE_URL при необходимости
npm install
export $(cat .env | xargs)    # или задать переменные любым удобным способом
npm run dev                   # tsx watch, http://localhost:3000
```

Таблицы создаются, а seed (8 стартовых материалов, 24 рецепта, 32 материала всего) применяется автоматически при каждом старте. Seed идемпотентен. Отдельно: `npm run seed`.

Продакшен-сборка: `npm run build && npm start`.

## API

Все ошибки возвращаются как `{ "error": string }` с кодом 400 / 404 / 500.

| Метод | Путь | Тело / параметры | Ответ |
|---|---|---|---|
| GET | `/health` | — | `{ status: "ok", db: "ok" }` |
| GET | `/api/materials` | `?sessionId=...` | `{ materials: Material[], discoveredMaterialIds: number[] }` (стартовые всегда включены) |
| POST | `/api/craft` | `{ sessionId, materialAId, materialBId }` | `{ matched: true, isNewDiscovery, resultMaterial }` или `{ matched: false, message: "Комбинация не дала результата" }` |
| POST | `/api/reset` | `{ sessionId }` | `{ ok: true, removed: number }` |

`Material = { id, slug, name, tier, isStarter }`.

Примечания к реализации:
- Пара ингредиентов в `recipes` хранится нормализованной (`a <= b`, CHECK + UNIQUE), поэтому A+B и B+A находят один рецепт.
- `discoveries` имеет UNIQUE(session_id, material_id): повторное открытие не создаёт дублей, `isNewDiscovery` вычисляется атомарно.
- **Осознанное отступление от SPEC.md:** `/api/craft` принимает только материалы, доступные сессии (стартовые или уже открытые), иначе 400. Так через API нельзя смешать ещё не открытые материалы. Решение согласовано при разработке.

Пример:

```bash
curl -X POST http://localhost:3000/api/craft \
  -H 'Content-Type: application/json' \
  -d '{"sessionId":"demo","materialAId":1,"materialBId":2}'
# {"matched":true,"isNewDiscovery":true,"resultMaterial":{"id":9,"slug":"steam","name":"Пар","tier":2,"isStarter":false}}
```

## Лог расхода токенов

[TOKEN_USAGE.md](TOKEN_USAGE.md) собран скриптом `node scripts/token-usage.mjs <transcript.jsonl>` из транскрипта сессии Claude Code (поле `usage` каждого ответа модели).

## Деплой бесплатно: Neon + Render

1. **База (Neon)**: зарегистрироваться на https://neon.tech, создать проект, скопировать connection string вида `postgresql://...neon.tech/neondb?sslmode=require`.
2. **Сервис (Render)**: https://render.com → New → Blueprint → выбрать этот репозиторий (используется `render.yaml`). Либо New → Web Service: Build `npm ci --include=dev && npm run build`, Start `npm start`, Health check `/health`.
3. В Environment задать `DATABASE_URL` (из Neon) и `CORS_ORIGIN` (URL фронтенда, например `https://alchemy-forge.vercel.app`).
4. После деплоя проверить `https://<service>.onrender.com/health`.

Бесплатный инстанс Render засыпает без трафика, первый запрос после простоя может идти 30-60 секунд.
