import { z } from "zod";
import { GeoEntitySchema, type GeoEntity } from "@/types/schema";
import type {
  CompleteSingleRequest,
  CompleteSingleResponse,
} from "@/types/ai";
import { resolveAiConfig } from "@/lib/server/ai-config";
import {
  chatJson,
  researchToContext,
  searchWeb,
} from "@/lib/server/llm";
import {
  COMPLETE_SINGLE_SYSTEM,
  completeSingleUserPrompt,
} from "@/lib/server/ai-prompts";
import { AI_DISCLAIMER, mockCompleteSingle } from "@/lib/server/ai-mocks";

const AiCompleteEnvelopeSchema = z.object({
  entity: GeoEntitySchema,
});

function sanitiseResearch(
  hits: Awaited<ReturnType<typeof searchWeb>>,
) {
  return hits.slice(0, 5).map((hit) => ({
    ...hit,
    content: hit.content.slice(0, 600),
  }));
}

const attractionCategories = new Set(["attraction", "nature", "shopping", "wishlist"]);

function normaliseEntity(
  entity: GeoEntity,
  kind: "attraction" | "restaurant" | "hotel",
  request: CompleteSingleRequest,
): GeoEntity {
  const category =
    kind === "restaurant"
      ? entity.category === "cafe"
        ? "cafe"
        : "restaurant"
      : kind === "hotel"
        ? "hotel"
        : attractionCategories.has(entity.category)
          ? entity.category
          : "attraction";
  return {
    ...entity,
    id: entity.id.startsWith("ai-") ? `${entity.id}-${Date.now().toString(36)}` : entity.id,
    name: entity.name.trim(),
    city: entity.city?.trim() || request.city || "目的地",
    country: entity.country?.trim() || request.country || "目的地",
    category,
    description: entity.description?.trim(),
    image: entity.image?.trim() || undefined,
    tags: entity.tags?.filter(Boolean) ?? [],
    source: "ai",
  };
}

export async function completeSingle(
  request: CompleteSingleRequest,
): Promise<CompleteSingleResponse> {
  const config = await resolveAiConfig();
  if (!config.apiKey) {
    return {
      source: "mock",
      entity: mockCompleteSingle(request),
      notice: AI_DISCLAIMER,
    };
  }

  const started = Date.now();
  const research = await searchWeb(
    `${request.name} ${request.city ?? ""} ${request.country ?? ""} 地址 评价 开放时间`,
    4,
  );
  const result = await chatJson<{ entity: GeoEntity }>({
    system: COMPLETE_SINGLE_SYSTEM,
    user: completeSingleUserPrompt(request, researchToContext(research)),
    schema: AiCompleteEnvelopeSchema,
    maxTokens: 4096,
    temperature: 0.25,
    timeoutMs: 40_000,
    repairAttempts: 1,
  });

  const entity = normaliseEntity(result.entity, request.kind, request);
  return {
    source: "ai",
    entity,
    research: sanitiseResearch(research),
    notice: config.tavilyKey
      ? "已结合联网检索补全；关键信息请二次核验。"
      : "来自模型知识库；关键信息请二次核验。",
    elapsedMs: Date.now() - started,
  };
}
