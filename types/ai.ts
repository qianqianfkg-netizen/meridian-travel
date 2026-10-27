import { z } from "zod";
import {
  CountryBriefingSchema,
  CountryProfileSchema,
  GeoEntitySchema,
  TransportItemSchema,
} from "@/types/schema";

/* ------------------------------------------------------------------ */
/* Engine status & runtime configuration                               */
/* ------------------------------------------------------------------ */

export const AiConfigSourceSchema = z.enum(["env", "runtime", "none"]);

export const AiEngineStatusSchema = z.object({
  configured: z.boolean(),
  vision: z.boolean(),
  tavily: z.boolean(),
  source: AiConfigSourceSchema,
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  visionModel: z.string().optional(),
  keyHint: z.string().optional(),
  provider: z.string().optional(),
});
export type AiEngineStatus = z.infer<typeof AiEngineStatusSchema>;

export const AiConfigInputSchema = z.object({
  baseUrl: z.string().trim().max(300).optional(),
  apiKey: z.string().trim().max(400).optional(),
  model: z.string().trim().max(160).optional(),
  visionModel: z.string().trim().max(160).optional(),
  tavilyKey: z.string().trim().max(400).optional(),
});
export type AiConfigInput = z.infer<typeof AiConfigInputSchema>;

export const AiTestResponseSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().nonnegative(),
  model: z.string(),
  message: z.string(),
});
export type AiTestResponse = z.infer<typeof AiTestResponseSchema>;

/* ------------------------------------------------------------------ */
/* Web research                                                        */
/* ------------------------------------------------------------------ */

export const AiResearchHitSchema = z.object({
  title: z.string(),
  url: z.string(),
  content: z.string(),
});
export type AiResearchHit = z.infer<typeof AiResearchHitSchema>;

/* ------------------------------------------------------------------ */
/* Briefing generation                                                 */
/* ------------------------------------------------------------------ */

/**
 * Module 2 request contract. `countryName` accepts a country name, an
 * English name or a two-letter ISO code; `forceRefresh` bypasses both the
 * Supabase and local caches.
 */
export const CountryBriefingRequestSchema = z.object({
  countryName: z.string().trim().min(1, "请输入国家名").max(80),
  forceRefresh: z.boolean().optional().default(false),
});
export type CountryBriefingRequest = z.infer<typeof CountryBriefingRequestSchema>;

export const BriefingSourceSchema = z.enum(["ai", "cache", "archive"]);
export type BriefingSource = z.infer<typeof BriefingSourceSchema>;

export const CountryBriefingResponseSchema = z.object({
  source: BriefingSourceSchema,
  cached: z.boolean().default(false),
  briefing: CountryBriefingSchema,
  research: z.array(AiResearchHitSchema).optional(),
  notice: z.string().optional(),
  elapsedMs: z.number().optional(),
});
export type CountryBriefingResponse = z.infer<
  typeof CountryBriefingResponseSchema
>;

/**
 * Legacy request/response kept for the v0.2 briefing endpoint contract.
 * New clients should use `CountryBriefingRequestSchema`.
 */
export const BriefingRequestSchema = z.object({
  query: z.string().trim().min(2, "至少输入两个字符").max(120),
  focus: z
    .enum(["auto", "geopolitics", "history", "food", "nature"])
    .default("auto"),
});
export type BriefingRequest = z.infer<typeof BriefingRequestSchema>;

export const BriefingResponseSchema = z.object({
  source: z.enum(["ai", "mock"]),
  profile: CountryProfileSchema,
  research: z.array(AiResearchHitSchema).optional(),
  notice: z.string().optional(),
  elapsedMs: z.number().optional(),
});
export type BriefingResponse = z.infer<typeof BriefingResponseSchema>;

/* ------------------------------------------------------------------ */
/* Atom generation                                                     */
/* ------------------------------------------------------------------ */

export const AtomsRequestSchema = z.object({
  destination: z.string().trim().min(2).max(80),
  country: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(6000).optional(),
  count: z.number().int().min(1).max(6).default(4),
});
export type AtomsRequest = z.infer<typeof AtomsRequestSchema>;

export const AtomsResponseSchema = z.object({
  source: z.enum(["ai", "mock"]),
  entities: z.array(GeoEntitySchema).min(1).max(8),
  research: z.array(AiResearchHitSchema).optional(),
  notice: z.string().optional(),
  elapsedMs: z.number().optional(),
});
export type AtomsResponse = z.infer<typeof AtomsResponseSchema>;

export const CompleteSingleRequestSchema = z.object({
  kind: z.enum(["attraction", "restaurant", "hotel"]),
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional(),
  country: z.string().trim().max(80).optional(),
  context: z.string().trim().max(4000).optional(),
});
export type CompleteSingleRequest = z.infer<typeof CompleteSingleRequestSchema>;

export const CompleteSingleResponseSchema = z.object({
  source: z.enum(["ai", "mock"]),
  entity: GeoEntitySchema,
  research: z.array(AiResearchHitSchema).optional(),
  notice: z.string().optional(),
  elapsedMs: z.number().optional(),
});
export type CompleteSingleResponse = z.infer<typeof CompleteSingleResponseSchema>;

/* ------------------------------------------------------------------ */
/* Vision OCR                                                          */
/* ------------------------------------------------------------------ */

export const OcrTransportRequestSchema = z.object({
  image: z
    .string()
    .min(64)
    .max(7_000_000)
    .refine(
      (value) => /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(value),
      "需要 data:image/*;base64 图片",
    ),
  hint: z.string().trim().max(300).optional(),
});

export const OcrTransportResponseSchema = z.object({
  source: z.literal("llm"),
  ticket: TransportItemSchema,
  model: z.string(),
  elapsedMs: z.number().nonnegative(),
});
export type OcrTransportResponse = z.infer<typeof OcrTransportResponseSchema>;

export const AiApiErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
});
