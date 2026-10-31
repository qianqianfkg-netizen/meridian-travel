import { NextRequest, NextResponse } from "next/server";
import {
  BriefingRequestSchema,
  BriefingResponseSchema,
  CountryBriefingRequestSchema,
  CountryBriefingResponseSchema,
} from "@/types/ai";
import {
  ArchiveMissError,
  briefingToProfile,
  generateCountryBriefing,
} from "@/lib/server/briefing-generation";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/briefing
 *
 * Module 2 contract:
 *   { countryName: string, forceRefresh?: boolean }
 *   → { source: "ai" | "cache" | "archive", cached, briefing, ... }
 *
 * The legacy `{ query, focus }` shape is still accepted and projected into
 * the old `CountryProfile` envelope so v0.2 scripts keep working.
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const raw = (await request.json()) as unknown;
    const isModule2 =
      Boolean(raw) &&
      typeof raw === "object" &&
      "countryName" in (raw as Record<string, unknown>);

    if (isModule2) {
      const payload = CountryBriefingRequestSchema.parse(raw);
      const result = await generateCountryBriefing(
        payload.countryName,
        payload.forceRefresh,
      );
      return aiSuccess(CountryBriefingResponseSchema.parse(result));
    }

    const legacy = BriefingRequestSchema.parse(raw);
    const result = await generateCountryBriefing(legacy.query, false);
    return aiSuccess(
      BriefingResponseSchema.parse({
        source: result.source === "ai" ? "ai" : "mock",
        profile: briefingToProfile(result.briefing),
        research: result.research,
        notice: result.notice,
        elapsedMs: result.elapsedMs,
      }),
    );
  } catch (error) {
    if (error instanceof ArchiveMissError) {
      return NextResponse.json(
        { error: error.message, code: error.code, stage: "Archive" },
        { status: 404 },
      );
    }
    return aiErrorResponse(error);
  }
}
