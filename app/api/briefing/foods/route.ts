import { NextRequest } from "next/server";
import { z } from "zod";
import { generateBriefingFoods } from "@/lib/server/briefing-foods";
import { readHeaderRuntimeConfig } from "@/lib/server/ai-config";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  countryName: z.string().trim().min(1).max(80),
});

/**
 * POST /api/briefing/foods
 *
 * Regenerate only the food gallery for a country (3–4 dishes), patching the
 * cached dossier when possible. Used by the inline "refresh foods" button when
 * a previous generation left safe placeholders.
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const { countryName } = BodySchema.parse(await request.json());
    const started = Date.now();
    const { foods, patchedCache } = await generateBriefingFoods(countryName, {
      byok: Boolean(readHeaderRuntimeConfig()?.apiKey?.trim()),
    });
    return aiSuccess({
      countryName,
      signatureFoods: foods,
      source: "ai",
      patchedCache,
      elapsedMs: Date.now() - started,
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
