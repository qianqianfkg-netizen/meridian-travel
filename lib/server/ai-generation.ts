import { z } from "zod";
import {
  CountryProfileSchema,
  GeoEntitySchema,
  type CountryProfile,
  type GeoEntity,
} from "@/types/schema";
import type {
  AtomsRequest,
  CompleteSingleRequest,
  AtomsResponse,
  BriefingResponse,
  CompleteSingleResponse,
} from "@/types/ai";
import { resolveAiConfig } from "@/lib/server/ai-config";
import {
  chatJson,
  researchToContext,
  searchWeb,
} from "@/lib/server/llm";
import {
  ATTRACTION_SYSTEM,
  BRIEFING_SYSTEM,
  COMPLETE_SINGLE_SYSTEM,
  RESTAURANT_SYSTEM,
  attractionUserPrompt,
  briefingUserPrompt,
  completeSingleUserPrompt,
  restaurantUserPrompt,
} from "@/lib/server/ai-prompts";
import {
  AI_DISCLAIMER,
  mockAttractions,
  mockBriefing,
  mockCompleteSingle,
  mockRestaurants,
} from "@/lib/server/ai-mocks";

const AiCountryProfileSchema = CountryProfileSchema.extend({
  code: z.string().trim().length(2),
  timeZone: z.string().trim().refine(
    (value) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
        return true;
      } catch {
        return false;
      }
    },
    { message: "必须是合法的 IANA 时区" },
  ),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase()),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "accent 必须是 #RRGGBB"),
  stats: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      note: z.string().optional(),
    }),
  ).length(4),
  sections: z.array(z.object({
    kicker: z.string(),
    heading: z.string(),
    paragraphs: z.array(z.string()).min(2),
    pullQuote: z.string().optional(),
  })).length(4),
});

const AiAtomsEnvelopeSchema = z.object({
  entities: z.array(GeoEntitySchema).min(1).max(8),
});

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

function normaliseProfile(profile: CountryProfile): CountryProfile {
  return {
    ...profile,
    code: profile.code.toUpperCase(),
    name: profile.name.trim().slice(0, 24),
    nameEn: profile.nameEn.trim(),
    image: "",
    stats: profile.stats.slice(0, 4),
    sections: profile.sections.slice(0, 4).map((section, index) => ({
      ...section,
      paragraphs: section.paragraphs.filter(Boolean),
      kicker:
        section.kicker.trim() ||
        `${String(index + 1).padStart(2, "0")} · ${
          ["引子", "现在", "历史", "未来"][index] ?? "观察"
        }`,
    })),
  };
}

export async function generateBriefing(
  query: string,
  focus: string,
): Promise<BriefingResponse> {
  const config = await resolveAiConfig();
  if (!config.apiKey) {
    return {
      source: "mock",
      profile: mockBriefing(query),
      notice: AI_DISCLAIMER,
    };
  }

  const started = Date.now();
  const research = await searchWeb(
    `${query} 政治 经济 历史 地理 深度 旅行 攻略`,
    5,
  );
  const profile = await chatJson({
    system: BRIEFING_SYSTEM,
    user: briefingUserPrompt(
      query,
      focus,
      researchToContext(research),
    ),
    schema: AiCountryProfileSchema,
    maxTokens: 5200,
    temperature: 0.45,
    timeoutMs: 75_000,
    repairAttempts: 1,
  });

  return {
    source: "ai",
    profile: normaliseProfile(profile),
    research: sanitiseResearch(research),
    notice: config.tavilyKey
      ? research.length
        ? `已联网检索 ${research.length} 条资料，并由 ${config.model} 结构化。`
        : "已尝试联网检索但未返回结果，内容来自模型知识库。"
      : "未配置 TAVILY_API_KEY，内容来自模型知识库；事实请以原始资料为准。",
    elapsedMs: Date.now() - started,
  };
}

const allowedAttractionCategories = new Set([
  "attraction",
  "nature",
  "shopping",
  "wishlist",
]);

function normaliseEntity(
  entity: GeoEntity,
  kind: "attraction" | "restaurant" | "hotel",
  request: AtomsRequest | CompleteSingleRequest,
): GeoEntity {
  const category =
    kind === "restaurant"
      ? entity.category === "cafe"
        ? "cafe"
        : "restaurant"
      : kind === "hotel"
        ? "hotel"
        : allowedAttractionCategories.has(entity.category)
          ? entity.category
          : "attraction";
  return {
    ...entity,
    id: entity.id.startsWith("ai-") ? `${entity.id}-${Date.now().toString(36)}` : entity.id,
    name: entity.name.trim(),
    city:
      entity.city?.trim() ||
      ("destination" in request ? request.destination : request.city) ||
      "目的地",
    country:
      entity.country?.trim() ||
      ("country" in request ? request.country : undefined) ||
      "目的地",
    category,
    description: entity.description?.trim(),
    image: entity.image?.trim() || undefined,
    tags: entity.tags?.filter(Boolean) ?? [],
    source: "ai",
  };
}

export async function generateAtoms(
  kind: "attraction" | "restaurant",
  request: AtomsRequest,
): Promise<AtomsResponse> {
  const config = await resolveAiConfig();
  if (!config.apiKey) {
    return {
      source: "mock",
      entities:
        kind === "attraction"
          ? mockAttractions(request)
          : mockRestaurants(request),
      notice: AI_DISCLAIMER,
    };
  }

  const started = Date.now();
  const research = await searchWeb(
    `${request.destination} ${
      kind === "restaurant" ? "餐厅 咖啡 评价" : "景点 最佳时间 动线"
    } ${request.theme ?? ""}`,
    5,
  );
  const result = await chatJson<{ entities: GeoEntity[] }>({
    system: kind === "attraction" ? ATTRACTION_SYSTEM : RESTAURANT_SYSTEM,
    user:
      kind === "attraction"
        ? attractionUserPrompt(request, researchToContext(research))
        : restaurantUserPrompt(request, researchToContext(research)),
    schema: AiAtomsEnvelopeSchema,
    maxTokens: 4200,
    temperature: 0.4,
    timeoutMs: 60_000,
    repairAttempts: 1,
  });

  const entities = result.entities
    .map((entity) => normaliseEntity(entity, kind, request))
    .filter((entity) =>
      kind === "restaurant"
        ? entity.category === "restaurant" || entity.category === "cafe"
        : true,
    )
    .slice(0, request.count);

  if (!entities.length) {
    throw new Error("模型没有返回符合要求的素材，请重试或换一个主题");
  }

  return {
    source: "ai",
    entities,
    research: sanitiseResearch(research),
    notice: config.tavilyKey
      ? "已结合联网检索并完成结构化。请在使用前核对营业时间与坐标。"
      : "未配置 TAVILY_API_KEY，内容来自模型知识库；请在使用前核对事实。",
    elapsedMs: Date.now() - started,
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
    maxTokens: 2000,
    temperature: 0.25,
    timeoutMs: 45_000,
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
