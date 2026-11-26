import { pool, migrate } from "./db";

type M = [slug: string, name: string, tier: number];

const STARTERS: M[] = [
  ["fire", "Огонь", 1], ["water", "Вода", 1], ["earth", "Земля", 1], ["air", "Воздух", 1],
  ["iron", "Железо", 1], ["wood", "Дерево", 1], ["root", "Корень", 1], ["spark", "Искра", 1],
];

const CRAFTED: M[] = [
  ["steam", "Пар", 2], ["clay", "Глина", 2], ["coal", "Уголь", 2], ["ingot", "Кованое железо", 2],
  ["lava", "Лава", 2], ["cloud", "Облако", 2], ["dust", "Пыль", 2], ["sprout", "Росток", 2],
  ["lightning", "Молния", 2], ["rust", "Ржавчина", 2], ["tool", "Инструмент", 2], ["herb", "Трава", 2],
  ["brick", "Кирпич", 3], ["steel", "Сталь", 3], ["storm", "Гроза", 3], ["potion", "Зелье", 3],
  ["obsidian", "Обсидиан", 3], ["glass", "Стекло", 3], ["mechanism", "Механизм", 3], ["forge", "Кузня", 3],
  ["elixir", "Эликсир", 4], ["thunder_blade", "Громовой клинок", 4],
  ["philosophers_stone", "Философский камень", 4], ["golem", "Голем", 4],
];

// [ингредиент A, ингредиент B, результат]
const RECIPES: [string, string, string][] = [
  ["fire", "water", "steam"], ["earth", "water", "clay"], ["wood", "fire", "coal"],
  ["iron", "fire", "ingot"], ["earth", "fire", "lava"], ["air", "water", "cloud"],
  ["earth", "air", "dust"], ["root", "water", "sprout"], ["spark", "air", "lightning"],
  ["iron", "water", "rust"], ["wood", "iron", "tool"], ["root", "earth", "herb"],
  ["clay", "fire", "brick"], ["ingot", "coal", "steel"], ["cloud", "lightning", "storm"],
  ["herb", "water", "potion"], ["lava", "water", "obsidian"], ["dust", "fire", "glass"],
  ["steam", "ingot", "mechanism"], ["brick", "tool", "forge"],
  ["potion", "spark", "elixir"], ["steel", "lightning", "thunder_blade"],
  ["obsidian", "spark", "philosophers_stone"], ["mechanism", "steel", "golem"],
];

// Идемпотентно: повторный запуск обновляет материалы и не дублирует рецепты.
export async function seed(): Promise<void> {
  const ids = new Map<string, number>();
  const all = [...STARTERS.map((m) => [...m, true] as const), ...CRAFTED.map((m) => [...m, false] as const)];
  for (const [slug, name, tier, isStarter] of all) {
    const { rows } = await pool.query<{ id: number }>(
      `INSERT INTO materials (slug, name, tier, is_starter) VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, tier = EXCLUDED.tier, is_starter = EXCLUDED.is_starter
       RETURNING id`,
      [slug, name, tier, isStarter],
    );
    ids.set(slug, rows[0].id);
  }
  for (const [a, b, result] of RECIPES) {
    const [x, y] = [ids.get(a)!, ids.get(b)!].sort((p, q) => p - q);
    await pool.query(
      `INSERT INTO recipes (ingredient_a_id, ingredient_b_id, result_material_id) VALUES ($1, $2, $3)
       ON CONFLICT (ingredient_a_id, ingredient_b_id) DO NOTHING`,
      [x, y, ids.get(result)!],
    );
  }
}

if (require.main === module) {
  migrate()
    .then(seed)
    .then(() => console.log(`Seed OK: ${STARTERS.length + CRAFTED.length} materials, ${RECIPES.length} recipes`))
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => pool.end());
}
