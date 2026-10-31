import { z } from "zod";
import {
  CountryBriefingSchema,
  GeographyProfileSchema,
  HeroStatSchema,
  IanaTimeZoneSchema,
  IconicHighlightSchema,
  PracticalInfoSchema,
  SignatureFoodSchema,
} from "@/types/schema";

/**
 * Wire contract for the model output. The model never supplies `id` or
 * `updatedAt`; the server owns those so cache keys stay deterministic.
 */
export const AiCountryBriefingSchema = CountryBriefingSchema.omit({
  id: true,
  updatedAt: true,
}).extend({
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase()),
  nameEn: z.string().trim().min(1),
  timezone: IanaTimeZoneSchema,
  currencyCode: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase()),
  exchangeRateToCNY: z.coerce.number().finite().positive().max(100_000),
  religion: z.string().trim().min(1),
  geography: GeographyProfileSchema,
  heroStats: z.array(HeroStatSchema).length(4),
  iconicHighlights: z.array(IconicHighlightSchema).min(4).max(6),
  practicalInfo: PracticalInfoSchema,
  customsAndTaboos: z.array(z.string().trim().min(1)).min(3).max(8),
  signatureFoods: z.array(SignatureFoodSchema).min(3).max(8),
  deepDive: z.object({
    geographyAndEndowment: z.string().trim().min(180),
    currentStatus: z.string().trim().min(120),
    historicalEvolution: z.string().trim().min(120),
    futureOutlook: z.string().trim().min(80),
  }),
});

export type AiBriefingDraft = z.infer<typeof AiCountryBriefingSchema>;

/**
 * Split generation contract (latency optimisation).
 *
 * The full dossier is produced by two concurrent LLM calls instead of one
 * giant request:
 *   A) metadata + landmarks + restaurants/toolbox  → `AiBriefingMetaSchema`
 *   B) deep-dive four chapters                     → `AiDeepDiveEnvelopeSchema`
 * They are merged server-side before the final `CountryBriefingSchema.parse`.
 */
export const AiBriefingMetaSchema = AiCountryBriefingSchema.omit({
  deepDive: true,
});
export type AiBriefingMetaDraft = z.infer<typeof AiBriefingMetaSchema>;

export const AiDeepDiveEnvelopeSchema = z.object({
  deepDive: AiCountryBriefingSchema.shape.deepDive,
});
export type AiDeepDiveEnvelope = z.infer<typeof AiDeepDiveEnvelopeSchema>;
