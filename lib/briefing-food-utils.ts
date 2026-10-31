/**
 * Framework-free food helpers shared by the server pipeline and the browser
 * UI (no `next/*` or `node:*` imports so it is safe in client bundles).
 */

export type SignatureFood = { name: string; description: string };

const NAME_KEYS = ["name", "title", "dish", "dishName", "food", "foodName"];
const DESCRIPTION_KEYS = [
  "description",
  "summary",
  "reason",
  "desc",
  "intro",
  "note",
  "tastingNote",
  "why",
];

const TOP_LEVEL_ALIASES = [
  "signatureFoods",
  "foods",
  "dishes",
  "cuisine",
  "cuisines",
  "signatureDishes",
  "restaurants",
  "table",
  "foodGallery",
];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function firstText(
  record: Record<string, unknown>,
  keys: readonly string[],
  max: number,
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim().slice(0, max);
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value).slice(0, max);
    }
  }
  return undefined;
}

/** Flatten any known food payload shape into canonical `{name, description}`. */
export function normaliseFoods(value: unknown): SignatureFood[] {
  let list: unknown[] = [];
  if (Array.isArray(value)) {
    list = value;
  } else {
    const record = asRecord(value);
    for (const alias of TOP_LEVEL_ALIASES) {
      if (Array.isArray(record[alias])) {
        list = record[alias] as unknown[];
        break;
      }
    }
    if (!list.length && (record.name || record.title || record.dish)) {
      list = [record];
    }
  }

  const foods: SignatureFood[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const record = asRecord(item);
    const name = firstText(record, NAME_KEYS, 80);
    if (!name) continue;
    const key = name.toLowerCase().replace(/\s+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const description =
      firstText(record, DESCRIPTION_KEYS, 200) ??
      (Array.isArray(record.tags)
        ? (record.tags as unknown[])
            .filter((tag): tag is string => typeof tag === "string")
            .join(" · ")
            .slice(0, 200)
        : "") ??
      "";
    foods.push({ name, description });
    if (foods.length >= 4) break;
  }
  return foods;
}

export function isPlaceholderFood(food: SignatureFood): boolean {
  return /安全占位|当地风味\s*\d|模型本次输出不完整/.test(
    `${food.name} ${food.description}`,
  );
}

export function needsFoodsRefresh(foods: readonly SignatureFood[]): boolean {
  return foods.length === 0 || foods.some(isPlaceholderFood);
}
