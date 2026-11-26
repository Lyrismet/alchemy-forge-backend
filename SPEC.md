# SPEC.md — Alchemy Forge Backend

## 1. Цель
Минимальный надёжный REST API на Node.js + TypeScript + Express с подключением к PostgreSQL.

## 2. Таблицы БД (SQL / ORM)
- materials:
  - id (serial PK)
  - slug (text unique not null)
  - name (text not null)
  - tier (int not null default 1) — уровень редкости/тир (1..4)
  - is_starter (boolean not null default false)
- recipes:
  - id (serial PK)
  - ingredient_a_id (int FK -> materials.id)
  - ingredient_b_id (int FK -> materials.id)
  - result_material_id (int FK -> materials.id)
  - уникальность пары без учёта порядка (нормализация min(a, b), max(a, b) на уровне логики/индекса).
- discoveries:
  - id (serial PK)
  - session_id (text not null) — простой идентификатор сессии игрока с фронта
  - material_id (int FK -> materials.id)
  - discovered_at (timestamp default now)

## 3. Seed-данные
При старте (или отдельным скриптом seed.ts) наполнить базу:
- 8 стартовых материалов (is_starter = true): Огонь, Вода, Земля, Воздух, Железо, Дерево, Корень, Искра.
- 20-25 рецептов крафта (например: Огонь + Вода = Пар, Железо + Огонь = Слиток/Кованое железо, Дерево + Огонь = Уголь, Земля + Вода = Глина и т.д.).

## 4. Эндпоинты
- GET /health — проверка живости сервиса.
- GET /api/materials?sessionId=... — возвращает все материалы + список discoveredMaterialIds для sessionId (стартовые всегда доступны).
- POST /api/craft — принимает { sessionId, materialAId, materialBId }. Валидирует числа/ID, ищет рецепт в обе стороны ((A, B) или (B, A)). Если найден — записывает открытие в discoveries (если ещё не было) и возвращает { matched: true, isNewDiscovery: boolean, resultMaterial }. Если нет — возвращает { matched: false, message: "Комбинация не дала результата" }.
- POST /api/reset — принимает { sessionId }, сбрасывает прогресс сессии в discoveries (оставляя стартовые материалы).

## 5. Требования
- Включить CORS для фронтенда (через env CORS_ORIGIN).
- Читать DATABASE_URL и PORT из process.env.
- Ошибки возвращать в едином JSON-формате { error: string }.
- Не добавлять авторизацию, очереди, микросервисы и лишние зависимости.
