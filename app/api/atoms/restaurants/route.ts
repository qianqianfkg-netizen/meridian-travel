import { NextRequest, NextResponse } from "next/server";
import {
  LegacyAtomsRequestSchema,
  RestaurantAtomsRequestSchema,
  RestaurantAtomsResponseSchema,
} from "@/types/atom";
import {
  AtomRequestError,
  classifyAtomQuery,
  generateRestaurantAtoms,
} from "@/lib/server/atom-generation";
import { alignAtomsToScope } from "@/lib/atoms/scope";
import { atomToGeoEntity } from "@/lib/atoms/atom-utils";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * POST /api/atoms/restaurants
 *
 * New contract:
 *   { destination, cityOrArea?, forceRefresh? }
 *
 * Legacy v0.3 contract:
 *   { destination, country?, theme?, notes?, count? } -> { source, entities }
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const raw = (await request.json().catch(() => ({}))) as unknown;
    const legacy =
      isRecord(raw) &&
      ("count" in raw ||
        "country" in raw ||
        "theme" in raw ||
        "notes" in raw);

    if (legacy) {
      const payload = LegacyAtomsRequestSchema.parse(raw);
      const result = await generateRestaurantAtoms({
        destination: payload.destination,
        count: payload.count,
      });
      const entities = result.entities.map((entity) => ({
        ...entity,
        positiveCount: entity.positiveTags?.length ?? 0,
        negativeCount: entity.negativeTags?.length ?? 0,
        neutralCount: entity.neutralTags?.length ?? 0,
      }));
      return aiSuccess({
        source: result.source === "ai" ? "ai" : "mock",
        entities,
        research: result.research,
        notice: result.notice,
        elapsedMs: result.elapsedMs,
      });
    }

    const payload = RestaurantAtomsRequestSchema.parse(raw);
    const result = await generateRestaurantAtoms({
      destination: payload.destination,
      cityOrArea: payload.cityOrArea,
      forceRefresh: payload.forceRefresh,
    });
    const restaurants = alignAtomsToScope(result.atoms, payload.scope);
    const classification = classifyAtomQuery(payload.destination);
    const response = RestaurantAtomsResponseSchema.parse({
      ...result,
      atoms: restaurants,
      attractions: [],
      restaurants,
      entities: restaurants.map(atomToGeoEntity),
      granularity: classification.granularity,
      focus: classification.focus,
      scope: payload.scope,
    });
    return aiSuccess(response);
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
