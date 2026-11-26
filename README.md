# Alchemy Forge — Backend

REST API для крафт-игры «Alchemy Forge»: игрок смешивает два материала и открывает новые.
Стек: Node.js 20+, TypeScript, Express 5, PostgreSQL (драйвер `pg`, без ORM).

Спецификация: [SPEC.md](SPEC.md) · Исходный промпт: [PROMPT.md](PROMPT.md) · Правила работы с AI: [CLAUDE.md](CLAUDE.md)

## Переменные окружения

| Переменная | Обязательна | Описание |
|---|---|---|
| `DATABASE_URL` | да | Строка подключения к PostgreSQL. Для внешних облачных адресов SSL включается автоматически |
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

## Деплой на Render (сервер и база в одном месте)

Схему таблиц и данные создаёт сам бэкенд при старте. От Render нужен только хостинг: Web Service для API и PostgreSQL-сервер для базы. Оба описаны в `render.yaml`, поэтому создаются одним Blueprint.

1. Зарегистрироваться на https://render.com через «Sign in with GitHub».
2. **New → Blueprint**. При первом запуске нажать «Connect GitHub» и дать доступ к репозиторию `alchemy-forge-backend` (можно «Only select repositories»).
3. Выбрать репозиторий `alchemy-forge-backend`, ветка `main`. Render прочитает `render.yaml` и покажет два ресурса: базу `alchemy-forge-db` и сервис `alchemy-forge-backend`, оба Free.
4. Render попросит значение `CORS_ORIGIN`. Если адреса фронтенда ещё нет, ввести `*`, позже заменить. `DATABASE_URL` вводить не нужно, Render подставит внутренний адрес базы сам. `PORT` Render задаёт автоматически.
5. Нажать **Apply** (или «Deploy Blueprint»). Сначала создастся база (1-2 минуты), потом сборка и запуск сервиса (3-5 минут). Логи видны во вкладке сервиса → Logs; успешный старт заканчивается строкой `Alchemy Forge API on :10000`.
6. Вверху страницы сервиса будет адрес вида `https://alchemy-forge-backend-xxxx.onrender.com`. Проверить `https://.../health`, ответ `{"status":"ok","db":"ok"}`, и `https://.../api/materials?sessionId=test`.
7. Когда фронтенд задеплоен: сервис → **Environment** → `CORS_ORIGIN` = адрес фронтенда (без `/` в конце, несколько через запятую) → **Save Changes**. Render перезапустит сервис сам.
8. Адрес сервиса указать фронтенду в `VITE_API_URL`.

Ограничения бесплатного плана (по документации Render на момент разработки, стоит перепроверить):
- Web Service засыпает после ~15 минут без запросов, первый запрос после простоя идёт 30-60 секунд.
- Бесплатная база Render удаляется через 30 дней после создания, если не перейти на платный план. Для проверки тестового задания этого хватает; если нужно дольше, можно создать новую базу и обновить `DATABASE_URL`, данные пересоздадутся при старте.
- Один бесплатный PostgreSQL на аккаунт.
