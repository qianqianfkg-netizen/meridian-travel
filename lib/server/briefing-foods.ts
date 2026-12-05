import { z } from "zod";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { chatJson, LlmNotConfiguredError, createAiDeadline } from "@/lib/server/llm";
import {
  readBriefingCache,
  writeBriefingCache,
} from "@/lib/server/briefing-cache";
import { CountryBriefingSchema } from "@/types/schema";
import {
  normaliseFoods,
  type SignatureFood,
} from "@/lib/briefing-food-utils";

/**
 * Signature-food normalisation + a lightweight "regenerate only the food
 * gallery" pipeline.
 *
 * Models are inconsistent about the field names they emit (`foods`, `dishes`,
 * `cuisine`, `signatureDishes`, `restaurants` …) and about item keys
 * (`title`/`summary`/`reason` …). Every alias is folded into the canonical
 * `{ name, description }` shape here so the main briefing safe-placeholder
 * fallback is not triggered by a mere naming mismatch.
 */

export const SignatureFoodListSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      description: z.string().trim().min(1).max(200),
    }),
  )
  .min(3)
  .max(4);

export const BriefingFoodsSchema = z.object({
  signatureFoods: SignatureFoodListSchema,
});


const FOODS_SYSTEM = `你是 Meridian 的美食编辑，文风克制、具体、有在地感（参考《Monocle》与「经纬与长夜」）。
请为指定国家挑选 3–4 道极具代表性的地道美食或必吃餐厅。

硬性要求：
1. 只输出一个合法 json（JSON）对象，字段名必须是 "signatureFoods"。
2. signatureFoods 恰好 3–4 项，每项必须包含 "name"（具体菜名或餐厅名）与 "description"。
3. description 控制在 30–45 个汉字，写清风味、做法或吃法，拒绝空泛抒情与占位文字。
4. 不要输出图片 URL，不要输出解释文字，不要 Markdown 代码块。`;

function foodsUserPrompt(countryName: string) {
  return `目标国家 / 地区：「${countryName}」

请给出 3–4 道最具代表性的地道美食（含具体菜名与 30–45 字的精炼推介），只输出 json：
{"signatureFoods":[{"name":"菜名","description":"30–45 字的推介"}]}`;
}

/**
 * Generate only the food gallery for a country (used by the inline "refresh"
 * button when a cached dossier still contains safe-placeholder foods).
 * Best-effort patches the server cache; the client also updates its own store.
 */
export async function generateBriefingFoods(
  countryName: string,
  options: { byok?: boolean } = {},
): Promise<{ foods: SignatureFood[]; patchedCache: boolean }> {
  const config = await resolveAiConfig();
  if (!config.apiKey) throw new LlmNotConfiguredError();
  const deadline = createAiDeadline(20_000);

  const draft = await chatJson({
    system: FOODS_SYSTEM,
    user: foodsUserPrompt(countryName.trim()),
    schema: BriefingFoodsSchema,
    rootArrayKey: "signatureFoods",
    maxTokens: 900,
    temperature: 0.6,
    timeoutMs: 20_000,
    deadline,
    repairAttempts: 1,
    lenient: (value) => {
      const foods = normaliseFoods(value);
      return foods.length >= 3 ? { signatureFoods: foods } : null;
    },
  });

  const foods = normaliseFoods(draft.signatureFoods);
  if (foods.length < 3) {
    throw new Error("模型没有返回足够的美食条目，请稍后重试");
  }

  let patchedCache = false;
  try {
    const hit = await readBriefingCache(countryName);
    if (hit && !options.byok) {
      const updated = CountryBriefingSchema.parse({
        ...hit.briefing,
        signatureFoods: foods,
        updatedAt: new Date().toISOString(),
      });
      await writeBriefingCache(updated);
      patchedCache = true;
    }
  } catch (error) {
    // Cache patching is best-effort; the client still gets fresh foods.
    console.warn("[briefing] foods cache patch failed", error);
  }

  return { foods, patchedCache };
}


export type { SignatureFood };
export { normaliseFoods, isPlaceholderFood, needsFoodsRefresh } from "@/lib/briefing-food-utils";
