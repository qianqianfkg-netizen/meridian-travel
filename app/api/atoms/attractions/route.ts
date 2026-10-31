import { NextRequest, NextResponse } from "next/server";
import {
  AttractionAtomsRequestSchema,
  AttractionAtomsResponseSchema,
  LegacyAtomsRequestSchema,
} from "@/types/atom";
import {
  AtomRequestError,
  classifyAtomQuery,
  generateAttractionAtoms,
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
 * POST /api/atoms/attractions
 *
 * New contract:
 *   { destination, mode: "search" | "paste", rawText?, forceRefresh? }
 *
 * Legacy v0.3 contract (kept for the old AI dialog / regression script):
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
      const result = await generateAttractionAtoms({
        destination: payload.destination,
        mode: "search",
        country: payload.country,
        theme: [payload.theme, payload.notes].filter(Boolean).join(" "),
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

    const payload = AttractionAtomsRequestSchema.parse(raw);
    const result = await generateAttractionAtoms({
      destination: payload.destination,
      mode: payload.mode,
      rawText: payload.rawText,
      forceRefresh: payload.forceRefresh,
    });
    // Align the freshly fetched atoms to the active trip scope (e.g. a Kyoto
    // trip makes「伏见稻荷大社」carry destination=京都), then hand the UI the
    // granularity/focus metadata it needs to pin the exact POI.
    const atoms = alignAtomsToScope(result.atoms, payload.scope);
    const attractions = atoms.filter((atom) => atom.kind === "attraction");
    const restaurants = atoms.filter((atom) => atom.kind === "restaurant");
    const classification = classifyAtomQuery(payload.destination);
    const response = AttractionAtomsResponseSchema.parse({
      ...result,
      atoms,
      attractions,
      restaurants,
      entities: atoms.map(atomToGeoEntity),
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
