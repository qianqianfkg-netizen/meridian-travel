import { NextRequest, NextResponse } from "next/server";
import {
  CompleteAtomRequestSchema,
  CompleteAtomResponseSchema,
  LegacyCompleteAtomRequestSchema,
} from "@/types/atom";
import { CompleteSingleResponseSchema } from "@/types/ai";
import { completeSingle as legacyCompleteSingle } from "@/lib/server/ai-generation";
import {
  AtomRequestError,
  completeAtom,
} from "@/lib/server/atom-generation";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * POST /api/atoms/complete-single
 *
 * New contract:
 *   { name, destination, itemType: "attraction" | "restaurant" }
 *
 * Legacy v0.3 contract:
 *   { kind: "attraction" | "restaurant" | "hotel", name, city?, country?, context? }
 *
 * Legacy callers receive the old `{ source, entity }` response so the v0.3
 * dialog (and the AI regression script) keep working unchanged.
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const raw = (await request.json().catch(() => ({}))) as unknown;
    const legacy = isRecord(raw) && !("itemType" in raw);

    if (legacy) {
      const payload = LegacyCompleteAtomRequestSchema.parse(raw);
      if (payload.kind === "hotel") {
        const result = await legacyCompleteSingle({
          kind: payload.kind,
          name: payload.name,
          city: payload.city,
          country: payload.country,
          context: payload.context,
        });
        return aiSuccess(CompleteSingleResponseSchema.parse(result));
      }
      const destination =
        [payload.city, payload.country].filter(Boolean).join(" ") || "目的地";
      const result = await completeAtom({
        name: payload.name,
        destination,
        itemType: payload.kind,
      });
      return aiSuccess({
        source: result.source === "ai" ? "ai" : "mock",
        entity: result.entity,
        research: result.research,
        notice: result.notice,
        elapsedMs: result.elapsedMs,
      });
    }

    const payload = CompleteAtomRequestSchema.parse(raw);
    const result = await completeAtom({
      name: payload.name,
      destination: payload.destination,
      itemType: payload.itemType,
    });
    return aiSuccess(CompleteAtomResponseSchema.parse(result));
  } catch (error) {
    if (error instanceof AtomRequestError) {
      return NextResponse.json(
        { error: error.message, code: error.code, stage: "Request" },
        { status: error.status },
      );
    }
    return aiErrorResponse(error);
  }
}
