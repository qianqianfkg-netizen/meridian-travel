import { z } from "zod";
import { GeoEntitySchema } from "@/types/schema";

/**
 * Module 3 — Atomization contract.
 *
 * A「原子卡片」is the smallest schedulable unit the studio can reason about:
 * one real attraction or one real restaurant, with every field needed to put
 * it on a day plan without opening another tab.
 *
 * The schemas are deliberately strict at the boundary (API + cache) and
 * forgiving at the model boundary (see `Ai*DraftSchema` in the generation
 * module), so a hallucinated `durationHours` can never poison the cache.
 */

const NON_EMPTY = z.string().trim().min(1);
const HTTP_URL = z
  .string()
  .trim()
  .min(8)
  .max(1200)
  .refine(
    (value) => /^https?:\/\//i.test(value) || /^data:image\//i.test(value),
    "必须是 http(s) 或 data:image 图片地址",
  );

/** 0.5 步进的游玩时长（2.5h / 3h / 0.5h）。 */
export const HalfStepHoursSchema = z
  .number()
  .finite()
  .positive()
  .max(24)
  .refine(
    (value) => Math.abs(value * 2 - Math.round(value * 2)) < 1e-6,
    "必须按 0.5 小时步进",
  );

/** 正负向口碑标签：`{ tag: "菜品美味", countText: "1000+", sentiment: "positive" }` */
export const SentimentTagSchema = z.object({
  tag: NON_EMPTY.max(40),
  countText: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .refine((value) => /\d/.test(value), "countText 必须包含具体数量级"),
  sentiment: z.enum(["positive", "negative"]),
});

export type SentimentTag = z.infer<typeof SentimentTagSchema>;

const AtomBaseShape = {
  id: NON_EMPTY.max(120),
  name: NON_EMPTY.max(100),
  nameEn: z.string().trim().max(140).optional(),
  /** 用户输入的目的地原文，例如「土耳其 伊斯坦布尔+卡帕多奇亚」。 */
  destination: NON_EMPTY.max(160),
  city: NON_EMPTY.max(80),
  country: NON_EMPTY.max(80),
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase())
    .optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  address: z.string().trim().max(300).optional(),
  /** 分类胶囊，如「拜占庭建筑 · 世界遗产」「当地传统瓦罐烤肉」。 */
  categoryLabel: NON_EMPTY.max(80),
  /** 一句话犀利总结，卡片与抽屉共用。 */
  summary: NON_EMPTY.max(320),
  durationHours: HalfStepHoursSchema,
  openingHours: z.string().trim().max(260).optional(),
  images: z.array(HTTP_URL).min(1).max(3),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  source: z.enum(["ai", "archive", "manual", "paste"]).default("archive"),
  createdAt: z.string().datetime({ offset: true }),
};

/* ------------------------------------------------------------------ */
/* Attraction atom                                                     */
/* ------------------------------------------------------------------ */

export const AttractionAtomSchema = z.object({
  ...AtomBaseShape,
  kind: z.literal("attraction"),
  /** 门票与预约信息，必须是一句可执行的话。 */
  ticketInfo: NON_EMPTY.max(400),
  /** 开放时间（含季节性变化与闭馆日）。 */
  openingHours: NON_EMPTY.max(260),
  /** 最佳游玩时段，例如「清晨 7 点避开旅行团且顺光」。 */
  bestTimeToVisit: NON_EMPTY.max(220),
  /** 游玩动线串联建议。 */
  routeSuggestion: NON_EMPTY.max(320),
  /** 深度历史与人文背景（拒绝干瘪介绍）。 */
  historicalBackground: NON_EMPTY.max(1600),
  /** 避坑指南与着装 / 防骗注意事项。 */
  precautions: NON_EMPTY.max(600),
  highlights: z.array(z.string().trim().min(1).max(60)).max(6).default([]),
  rating: z.number().finite().min(0).max(5).optional(),
});

export type AttractionAtom = z.infer<typeof AttractionAtomSchema>;

/* ------------------------------------------------------------------ */
/* Restaurant atom                                                     */
/* ------------------------------------------------------------------ */

export const RestaurantAtomSchema = z.object({
  ...AtomBaseShape,
  kind: z.literal("restaurant"),
  /** Google Maps 评分，如 4.6。 */
  googleRating: z.number().finite().min(0).max(5),
  /** 跨平台综合分（0–100），用于排序。 */
  overallScore: z.number().finite().min(0).max(100),
  priceLevel: z.enum(["¥", "¥¥", "¥¥¥", "¥¥¥¥"]).optional(),
  cuisine: z.string().trim().max(60).optional(),
  signatureDish: z.string().trim().max(120).optional(),
  /** 3–6 条带数量级的正负向标签。 */
  sentimentTags: z.array(SentimentTagSchema).min(3).max(6),
  /** 综合跨平台口碑的一句话总结。 */
  summaryEvaluation: NON_EMPTY.max(320),
});

export type RestaurantAtom = z.infer<typeof RestaurantAtomSchema>;

export const DestinationAtomSchema = z.discriminatedUnion("kind", [
  AttractionAtomSchema,
  RestaurantAtomSchema,
]);

export type DestinationAtom = z.infer<typeof DestinationAtomSchema>;

export function isAttractionAtom(atom: DestinationAtom): atom is AttractionAtom {
  return atom.kind === "attraction";
}

export function isRestaurantAtom(atom: DestinationAtom): atom is RestaurantAtom {
  return atom.kind === "restaurant";
}

/* ------------------------------------------------------------------ */
/* Request contracts                                                   */
/* ------------------------------------------------------------------ */

/** Active trip context used to align freshly fetched atoms. */
export const AtomScopeSchema = z.object({
  destination: z.string().trim().max(160).optional(),
  countries: z
    .array(z.string().trim().min(1).max(80))
    .max(20)
    .optional(),
});

export type AtomScope = z.infer<typeof AtomScopeSchema>;

/** Three-level crawl granularity (area is the sub-level of a city). */
export const AtomGranularitySchema = z.enum([
  "country",
  "city",
  "area",
  "poi",
]);

export type AtomGranularity = z.infer<typeof AtomGranularitySchema>;

export const AtomFocusSchema = z.object({
  query: z.string(),
  country: z.string().optional(),
  city: z.string().optional(),
  area: z.string().optional(),
  /** Canonical archive name for a precise landmark query. */
  matchedName: z.string().optional(),
  itemKind: z.enum(["attraction", "restaurant"]).optional(),
});

export type AtomFocus = z.infer<typeof AtomFocusSchema>;

export const AttractionAtomsRequestSchema = z.object({
  destination: z.string().trim().min(1, "请输入目的地").max(160),
  mode: z.enum(["search", "paste"]).default("search"),
  rawText: z.string().trim().max(24_000).optional(),
  forceRefresh: z.boolean().optional().default(false),
  /** Optional trip scope; used to align atom.destination after fetch. */
  scope: AtomScopeSchema.optional(),
});

export type AttractionAtomsRequest = z.infer<
  typeof AttractionAtomsRequestSchema
>;

/**
 * Legacy v0.3 request kept so the AI regression script and older clients keep
 * working. `count` is clamped to the atom contract (3–10).
 */
export const LegacyAtomsRequestSchema = z.object({
  destination: z.string().trim().min(1).max(160),
  country: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(12_000).optional(),
  count: z.coerce.number().int().min(1).max(10).optional(),
});

export const RestaurantAtomsRequestSchema = z.object({
  destination: z.string().trim().min(1, "请输入目的地").max(160),
  cityOrArea: z.string().trim().max(80).optional(),
  forceRefresh: z.boolean().optional().default(false),
  /** Optional trip scope; used to align atom.destination after fetch. */
  scope: AtomScopeSchema.optional(),
});

export const CompleteAtomRequestSchema = z.object({
  name: z.string().trim().min(1, "请输入地点名称").max(120),
  destination: z.string().trim().min(1, "请输入目的地").max(160),
  itemType: z.enum(["attraction", "restaurant"]),
});

export type CompleteAtomRequest = z.infer<typeof CompleteAtomRequestSchema>;
export type RestaurantAtomsRequest = z.infer<
  typeof RestaurantAtomsRequestSchema
>;
export type LegacyAtomsRequest = z.infer<typeof LegacyAtomsRequestSchema>;

export const LegacyCompleteAtomRequestSchema = z.object({
  kind: z.enum(["attraction", "restaurant", "hotel"]).default("attraction"),
  name: z.string().trim().min(1).max(120),
  city: z.string().trim().max(80).optional(),
  country: z.string().trim().max(80).optional(),
  context: z.string().trim().max(4000).optional(),
});

/* ------------------------------------------------------------------ */
/* Response contracts                                                  */
/* ------------------------------------------------------------------ */

export const AtomSourceSchema = z.enum(["ai", "cache", "archive", "paste"]);
export type AtomSource = z.infer<typeof AtomSourceSchema>;

export const AtomResearchHitSchema = z.object({
  title: z.string(),
  url: z.string(),
  content: z.string(),
});

export type AtomResearchHit = z.infer<typeof AtomResearchHitSchema>;

const AtomResponseBase = {
  cached: z.boolean().default(false),
  notice: z.string().optional(),
  research: z.array(AtomResearchHitSchema).optional(),
  elapsedMs: z.number().optional(),
  cacheStore: z.enum(["supabase", "file"]).optional(),
  /** What the query resolved to: country / city / area / exact POI. */
  granularity: AtomGranularitySchema.optional(),
  focus: AtomFocusSchema.optional(),
  scope: AtomScopeSchema.optional(),
  engine: z
    .object({
      configured: z.boolean(),
      tavily: z.boolean(),
      model: z.string().optional(),
      geocoded: z.number().int().nonnegative().optional(),
    })
    .optional(),
};

export const AttractionAtomsResponseSchema = z.object({
  ...AtomResponseBase,
  source: AtomSourceSchema,
  /** Mixed list in paste mode; attraction-only in search mode. */
  atoms: z.array(DestinationAtomSchema).min(1),
  attractions: z.array(AttractionAtomSchema),
  restaurants: z.array(RestaurantAtomSchema),
  /** Legacy projection consumed by `AiAtomsDialog` and `scripts/e2e-ai.js`. */
  entities: z.array(GeoEntitySchema).min(1),
});

export type AttractionAtomsResponse = z.infer<
  typeof AttractionAtomsResponseSchema
>;

export const RestaurantAtomsResponseSchema = z.object({
  ...AtomResponseBase,
  source: AtomSourceSchema,
  atoms: z.array(RestaurantAtomSchema).min(1),
  attractions: z.array(AttractionAtomSchema).default([]),
  restaurants: z.array(RestaurantAtomSchema).min(1),
  entities: z.array(GeoEntitySchema).min(1),
});

export type RestaurantAtomsResponse = z.infer<
  typeof RestaurantAtomsResponseSchema
>;

export const CompleteAtomResponseSchema = z.object({
  source: AtomSourceSchema,
  atom: DestinationAtomSchema,
  /** Legacy projection (also used by the old single-atom dialog). */
  entity: GeoEntitySchema,
  notice: z.string().optional(),
  research: z.array(AtomResearchHitSchema).optional(),
  elapsedMs: z.number().optional(),
});

export type CompleteAtomResponse = z.infer<typeof CompleteAtomResponseSchema>;
