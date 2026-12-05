import {
  CountryBriefingSchema,
  type CountryBriefing,
} from "@/types/schema";
import type { AiResearchHit, CountryBriefingResponse } from "@/types/ai";
import { resolveAiConfig } from "@/lib/server/ai-config";
import {
  aiErrorMessage,
  chatJson,
  createAiDeadline,
  researchToContext,
  searchWeb,
} from "@/lib/server/llm";
import {
  COUNTRY_BRIEFING_DEEPDIVE_SYSTEM,
  COUNTRY_BRIEFING_META_SYSTEM,
  countryBriefingDeepDiveUserPrompt,
  countryBriefingMetaUserPrompt,
} from "@/lib/server/ai-prompts";
import { findArchiveBriefing } from "@/lib/briefings";
import {
  AiBriefingMetaSchema,
  AiDeepDiveEnvelopeSchema,
  type AiBriefingDraft,
} from "@/lib/server/briefing-schema";
import {
  lenientBriefingDraft,
  lenientBriefingMeta,
  lenientDeepDiveEnvelope,
  sanitiseFinalBriefing,
} from "@/lib/server/briefing-lenient";
import {
  briefingSupabaseConfigured,
  readBriefingCache,
  writeBriefingCache,
} from "@/lib/server/briefing-cache";
import { calibrateRate, getCnyRates } from "@/lib/server/exchange-rates";
import {
  isUsableImageUrl,
  resolveCountryImage,
} from "@/lib/server/country-image";

export class ArchiveMissError extends Error {
  code = "ARCHIVE_MISS";
  constructor(countryName: string) {
    super(
      `离线演示档案暂未收录「${countryName}」。配置 LLM_API_KEY 后即可实时生成全球任意国家。`,
    );
  }
}

const SAFE_IMAGE = "/art/globe-cover.svg";

function sanitiseResearch(hits: AiResearchHit[]) {
  return hits
    .filter((hit) => /^https?:\/\//i.test(hit.url ?? ""))
    .slice(0, 5)
    .map((hit) => ({
      ...hit,
      content: hit.content.slice(0, 600),
    }));
}

function sanitiseHighlightImages(
  highlights: CountryBriefing["iconicHighlights"] | undefined,
): CountryBriefing["iconicHighlights"] {
  return (highlights ?? []).map((highlight) => ({
    ...highlight,
    imageUrl:
      highlight.imageUrl && isUsableImageUrl(highlight.imageUrl)
        ? highlight.imageUrl
        : undefined,
  }));
}

function cachedResponse(
  briefing: CountryBriefing,
  store: "supabase" | "file",
  started: number,
): CountryBriefingResponse {
  return {
    source: "cache",
    cached: true,
    briefing,
    notice:
      store === "supabase"
        ? "已命中 Supabase 云端缓存 · 零 Token、零等待。"
        : "已命中服务端本地缓存 .data/briefings.json · 零 Token、零等待。",
    elapsedMs: Date.now() - started,
  };
}

/** Resolve with `fallback` if the promise takes longer than `ms`. */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallback: T,
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/**
 * The single server-side entry point for Module 2.
 *
 * Order of operations:
 * 1. cache (Supabase → local file), unless `forceRefresh`
 * 2. no key → curated offline archive
 * 3. key → Tavily research → LLM JSON → zod → cache
 * 4. generation failure → archive fallback when available
 */
export async function generateCountryBriefing(
  countryName: string,
  forceRefresh = false,
  options: { deadline?: ReturnType<typeof createAiDeadline>; byok?: boolean } = {},
): Promise<CountryBriefingResponse> {
  const query = countryName.trim();
  const started = Date.now();
  const deadline = options.deadline;

  if (!forceRefresh) {
    const hit = await readBriefingCache(query);
    if (hit) return cachedResponse(hit.briefing, hit.store, started);
  }

  const config = await resolveAiConfig();
  if (!config.apiKey) {
    const archived = findArchiveBriefing(query);
    if (!archived) throw new ArchiveMissError(query);
    return {
      source: "archive",
      cached: false,
      briefing: archived,
      notice:
        "📦 离线演示档案（配置 LLM_API_KEY 可解锁全球任意国家实时深度生成）。",
      elapsedMs: Date.now() - started,
    };
  }

  try {
    // 1) Research (bounded to 3.5s by searchWeb's AbortSignal) and FX run
    //    concurrently; both are strictly best-effort.
    const [research, fxTable] = await Promise.all([
      searchWeb(`${query} 最新 政治 经济 汇率 签证 社会 2026`, 5, deadline).catch(
        (error) => {
          console.warn("[briefing] research failed, continuing offline", error);
          return [];
        },
      ),
      getCnyRates().catch((error) => {
        console.warn("[briefing] fx lookup failed, using model estimate", error);
        return null;
      }),
    ]);

    const researchContext = researchToContext(research);
    const today = new Date().toISOString().slice(0, 10);

    // 2) Split the dossier into two concurrent, tightly bounded LLM calls.
    //    A single request had to emit every field serially (>60s on Vercel
    //    Hobby); two parallel requests are gated by the slower one (~15–25s).
    const [metaDraft, deepDiveDraft] = await Promise.all([
      chatJson({
        system: COUNTRY_BRIEFING_META_SYSTEM,
        user: countryBriefingMetaUserPrompt(query, researchContext, today),
        schema: AiBriefingMetaSchema,
        maxTokens: 3000,
        temperature: 0.5,
        timeoutMs: 28_000,
        // Retries only fire on JSON/parse failures (fast), never on success;
        // required for DeepSeek's occasional whitespace-only response.
        repairAttempts: 1,
        lenient: (value) => lenientBriefingMeta(value, query),
      }),
      chatJson({
        system: COUNTRY_BRIEFING_DEEPDIVE_SYSTEM,
        user: countryBriefingDeepDiveUserPrompt(query, researchContext, today),
        schema: AiDeepDiveEnvelopeSchema,
        maxTokens: 3000,
        temperature: 0.5,
        timeoutMs: 28_000,
        repairAttempts: 1,
        lenient: lenientDeepDiveEnvelope,
      }),
    ]);

    const draft: AiBriefingDraft = {
      ...metaDraft,
      deepDive: deepDiveDraft.deepDive,
    };

    // 3) Enrichment (hero/highlight photos + FX) is capped at 2.5s total so a
    //    slow Wikimedia endpoint can never push the route to the 60s ceiling.
    const [image, calibration] = await Promise.all([
      withTimeout(
        resolveCountryImage(draft.nameEn, draft.countryName).catch((error) => {
          console.warn("[briefing] hero image lookup failed", error);
          return null;
        }),
        2_500,
        null,
      ),
      Promise.resolve(calibrateRate(fxTable, draft.currencyCode)),
    ]);
    const resolvedHero =
      image && isUsableImageUrl(image.url) ? image.url : SAFE_IMAGE;
    const calibratedRate = calibration?.rateToCny ?? draft.exchangeRateToCNY;
    const highlightBudget = deadline?.remainingMs(2_500) ?? 2_500;
  const highlights = await withTimeout(
      Promise.all(
        draft.iconicHighlights.map(async (highlight) => {
          const found = await resolveCountryImage(
            highlight.nameEn ?? highlight.name,
            `${draft.nameEn} ${highlight.city ?? ""}`,
          ).catch(() => null);
          return {
            ...highlight,
            // Never accept a model-authored image URL; only resolved Commons
            // assets are allowed into the dossier.
            imageUrl:
              found && isUsableImageUrl(found.url) ? found.url : undefined,
            coordinates: highlight.coordinates,
          };
        }),
      ).catch((error) => {
        console.warn("[briefing] highlight image lookup failed", error);
        return sanitiseHighlightImages(draft.iconicHighlights);
      }),
      highlightBudget,
      sanitiseHighlightImages(draft.iconicHighlights),
    );
    // If the hero search was rate-limited but a highlight photo resolved,
    // use that real country image instead of dropping to generic art.
    const imageUrl =
      highlights?.find((highlight) => highlight.imageUrl)?.imageUrl || resolvedHero;
    const now = new Date().toISOString();
    const briefingId = `ai-${draft.countryCode.toLowerCase()}-${Date.now().toString(36)}`;
    let briefing: CountryBriefing;
    try {
      briefing = CountryBriefingSchema.parse(
        sanitiseFinalBriefing({
          ...draft,
          id: briefingId,
          updatedAt: now,
          image: imageUrl,
          imageCredit: imageUrl ? "Wikimedia Commons" : undefined,
          iconicHighlights: highlights,
          exchangeRateToCNY: calibratedRate,
        }),
      );
    } catch (parseError) {
      // Last line of defence: re-run the lenient coercion on the merged draft
      // instead of throwing away a generation that already consumed tokens.
      console.warn("[briefing] final schema parse failed, coercing", parseError);
      const coerced = lenientBriefingDraft(
        { ...draft, iconicHighlights: highlights },
        query,
      );
      if (!coerced) throw parseError;
      briefing = CountryBriefingSchema.parse({
        ...coerced,
        id: briefingId,
        updatedAt: now,
        image: imageUrl,
        imageCredit: imageUrl ? "Wikimedia Commons" : undefined,
        exchangeRateToCNY: calibratedRate,
      });
    }
    const degraded = [
      briefing.deepDive.geographyAndEndowment,
      briefing.deepDive.currentStatus,
      briefing.deepDive.historicalEvolution,
      briefing.deepDive.futureOutlook,
    ].some(
      (chapter) =>
        typeof chapter === "string" && chapter.includes("安全占位"),
    );

    try {
      if (!options.byok && !degraded) await writeBriefingCache(briefing);
    } catch (cacheError) {
      // A read-only filesystem (serverless) must not throw away a valid
      // generation just because the local cache could not be written.
      console.warn("[briefing] cache write failed", cacheError);
    }

    const baseNotice = config.tavilyKey
      ? research.length
        ? `已联网检索 ${research.length} 条资料，并由 ${config.model} 并行写成深度长文。`
        : "已尝试联网检索但未返回结果，内容来自模型知识库；事实请以原始资料为准。"
      : "未配置 TAVILY_API_KEY，内容来自模型知识库；政策请以官方渠道为准。";
    const degradeNotice = degraded
      ? "（模型输出不完整，部分章节由安全兜底补齐，可点刷新重新生成。）"
      : "";
    const enrichment = [
      imageUrl
        ? `配图 · ${image?.credit ?? "Wikimedia Commons"}`
        : "配图暂用本地地形插画",
      calibration
        ? `汇率 · open.er-api.com 当日中间价`
        : "汇率沿用模型估算",
    ].join("；");

    return {
      source: "ai",
      cached: false,
      briefing,
      research: sanitiseResearch(research),
      notice: `${baseNotice} ${enrichment}${degradeNotice}。`,
      elapsedMs: Date.now() - started,
    };
  } catch (error) {
    console.error("[briefing] generation failed", error);
    const archived = findArchiveBriefing(query);
    if (!archived) throw error;
    return {
      source: "archive",
      cached: false,
      briefing: archived,
      notice: `AI 生成暂时失败，已回退内置档案：${aiErrorMessage(error).message}`,
      elapsedMs: Date.now() - started,
    };
  }
}

export function briefingCacheMode() {
  return briefingSupabaseConfigured() ? "supabase" : "file";
}

/* ------------------------------------------------------------------ */
/* Legacy projection (v0.2 clients / scripts)                          */
/* ------------------------------------------------------------------ */

function splitParagraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/**
 * Project the Module 2 briefing into the old four-section `CountryProfile`
 * so older clients and the AI regression script keep working.
 */
export function briefingToProfile(
  briefing: CountryBriefing,
): import("@/types/schema").CountryProfile {
  const section = (
    kicker: string,
    heading: string,
    text: string,
    min = 2,
  ) => {
    const paragraphs = splitParagraphs(text);
    while (paragraphs.length < min) paragraphs.push(text);
    return { kicker, heading, paragraphs };
  };
  return {
    code: briefing.countryCode,
    name: briefing.countryName,
    nameEn: briefing.nameEn ?? briefing.countryName,
    capital: briefing.capital ?? "首都",
    timeZone: briefing.timezone,
    currency: briefing.currencyCode,
    currencyName: briefing.currencyCode,
    languages: briefing.languages ?? ["当地语言"],
    flightFromShanghai:
      briefing.flightFromShanghai ?? "请以航司与实时航线信息为准",
    visa: briefing.practicalInfo.visaPolicy,
    bestSeason: briefing.bestSeason ?? "请以当地气候与节庆为准",
    accent: briefing.accent ?? "#8a6b4f",
    image: briefing.image ?? "",
    summary: briefing.summary ?? `${briefing.countryName}深度风物志`,
    issue: "ISSUE · 实时风物志",
    stats:
      briefing.heroStats?.map((stat) => ({
        label: stat.label,
        value: stat.value,
        note: stat.detail,
      })) ??
      briefing.stats ??
      [
        { label: "货币", value: briefing.currencyCode, note: "当地货币" },
        {
          label: "时区",
          value: briefing.timezone,
          note: "IANA 时区",
        },
        {
          label: "汇率",
          value: `1 ${briefing.currencyCode} ≈ ${briefing.exchangeRateToCNY} CNY`,
          note: "以实时汇率为准",
        },
        { label: "禁忌", value: `${briefing.customsAndTaboos.length} 条`, note: "行前必读" },
      ],
    sections: [
      {
        kicker: "01 · 引子",
        heading: `为什么现在要看${briefing.countryName}`,
        paragraphs: [
          briefing.summary ??
            `${briefing.countryName}值得从地图、财政与普通人的日常三条线一起读。`,
          "下面的三章分别回答：它现在如何运转、它为什么会变成今天这样、它接下来要面对什么。",
        ],
      },
      section(
        "02 · 现在",
        "第一章 · 当下镜像：政经结构与社会切面",
        briefing.deepDive.currentStatus,
      ),
      section(
        "03 · 历史",
        "第二章 · 历史回响：它为何演变成今天的模样",
        briefing.deepDive.historicalEvolution,
      ),
      section(
        "04 · 未来",
        "第三章 · 未来十字路口：机遇与挑战",
        briefing.deepDive.futureOutlook,
      ),
    ],
  };
}
