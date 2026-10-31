import {
  AiCountryBriefingSchema,
  type AiBriefingDraft,
  type AiBriefingMetaDraft,
  type AiDeepDiveEnvelope,
} from "@/lib/server/briefing-schema";
import { normaliseFoods } from "@/lib/briefing-food-utils";

/**
 * Partial-schema fallback for the country briefing.
 *
 * DeepSeek occasionally omits secondary fields, returns shorter chapters than
 * the prompt asks for, or gets cut off mid-object. Rather than throwing away a
 * generation the user already paid tokens for, this module fills every
 * secondary field with a safe placeholder and pads the four deep-dive chapters
 * to the schema's minimum length. Only a payload with no recognizable briefing
 * signal is rejected.
 */

const GEO_FALLBACK =
  "模型本次输出的地理章节不完整，这里保留安全占位：地形、邻国与资源禀赋请结合地图与官方资料核实后刷新生成。";
const CURRENT_FALLBACK =
  "模型本次输出的当下局势章节不完整，这里保留安全占位：政治体制、经济支柱与社会结构请以权威信源为准，可刷新重新生成。";
const HISTORY_FALLBACK =
  "模型本次输出的历史章节不完整，这里保留安全占位：关键历史转折与制度演变请以权威史料为准，可刷新重新生成。";
const FUTURE_FALLBACK =
  "模型本次输出的未来章节不完整，这里保留安全占位：产业转型、地缘机遇与人口挑战请以权威研究为准，可刷新重新生成。";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickText(value: unknown, fallback: string, max = 6000): string {
  if (typeof value === "string" && value.trim()) {
    return value.trim().slice(0, max);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value).slice(0, max);
  }
  return fallback;
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function pickArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Pad a short/absent chapter so the strict schema's min-length passes. */
function padToMin(text: string, min: number, fallback: string): string {
  let out = text.trim();
  if (!out) out = fallback;
  while (out.length < min) out += ` ${fallback}`;
  return out;
}

function buildGeography(value: unknown): AiBriefingDraft["geography"] {
  const raw = asRecord(value);
  const boundsRaw = asRecord(raw.bounds);
  const capitalRaw = asRecord(raw.capital);
  const neighborsRaw = asRecord(raw.neighbors);
  const allowedKinds = [
    "mountain",
    "river",
    "desert",
    "sea",
    "plain",
    "plateau",
    "forest",
    "lake",
  ] as const;
  const features = pickArray(raw.features)
    .map((item) => {
      const feature = asRecord(item);
      const kind = pickText(feature.kind, "", 20).toLowerCase();
      if (!allowedKinds.includes(kind as (typeof allowedKinds)[number])) {
        return null;
      }
      const label = pickText(feature.label, "", 40);
      if (!label) return null;
      return {
        label,
        kind: kind as (typeof allowedKinds)[number],
        ...(typeof feature.x === "number"
          ? { x: clampNumber(feature.x, 50, 0, 100) }
          : {}),
        ...(typeof feature.y === "number"
          ? { y: clampNumber(feature.y, 50, 0, 100) }
          : {}),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 8);

  const highest = asRecord(raw.highestPoint);
  const lowest = asRecord(raw.lowestPoint);
  const highestName = pickText(highest.name, "", 60);
  const lowestName = pickText(lowest.name, "", 60);

  return {
    region: pickText(raw.region, "地理区位待核实", 80),
    terrainSummary: pickText(raw.terrainSummary, "地形骨架待核实", 100),
    ...(highestName
      ? {
          highestPoint: {
            name: highestName,
            elevationM: clampNumber(highest.elevationM, 0, -500, 9000),
          },
        }
      : {}),
    ...(lowestName
      ? {
          lowestPoint: {
            name: lowestName,
            elevationM: clampNumber(lowest.elevationM, 0, -500, 9000),
          },
        }
      : {}),
    ...(Array.isArray(raw.coreRivers)
      ? {
          coreRivers: pickArray(raw.coreRivers)
            .map((item) => pickText(item, "", 40))
            .filter(Boolean)
            .slice(0, 6),
        }
      : {}),
    ...(Array.isArray(raw.coreRanges)
      ? {
          coreRanges: pickArray(raw.coreRanges)
            .map((item) => pickText(item, "", 40))
            .filter(Boolean)
            .slice(0, 6),
        }
      : {}),
    ...(Array.isArray(raw.climateZones)
      ? {
          climateZones: pickArray(raw.climateZones)
            .map((item) => pickText(item, "", 40))
            .filter(Boolean)
            .slice(0, 6),
        }
      : {}),
    bounds: {
      north: clampNumber(boundsRaw.north, 0, -90, 90),
      south: clampNumber(boundsRaw.south, 0, -90, 90),
      west: clampNumber(boundsRaw.west, 0, -180, 180),
      east: clampNumber(boundsRaw.east, 0, -180, 180),
    },
    capital: {
      name: pickText(capitalRaw.name, "首都待核实", 60),
      lat: clampNumber(capitalRaw.lat, 0, -90, 90),
      lng: clampNumber(capitalRaw.lng, 0, -180, 180),
    },
    neighbors: {
      north: pickText(neighborsRaw.north, "待核实", 80),
      south: pickText(neighborsRaw.south, "待核实", 80),
      east: pickText(neighborsRaw.east, "待核实", 80),
      west: pickText(neighborsRaw.west, "待核实", 80),
    },
    ...(Number(raw.areaKm2) > 0 ? { areaKm2: Number(raw.areaKm2) } : {}),
    ...(typeof raw.areaComparison === "string" && raw.areaComparison.trim()
      ? { areaComparison: raw.areaComparison.trim() }
      : {}),
    ...(typeof raw.population === "string" && raw.population.trim()
      ? { population: raw.population.trim() }
      : {}),
    ...(features.length ? { features } : {}),
  };
}

const HERO_STAT_DEFAULTS: Array<{
  label: string;
  value: string;
  detail: string;
}> = [
  { label: "GDP", value: "待核实", detail: "数据以官方统计为准" },
  { label: "人口", value: "待核实", detail: "数据以官方统计为准" },
  { label: "核心产业", value: "待核实", detail: "以当地统计为准" },
  { label: "社会指标", value: "待核实", detail: "以官方发布为准" },
];

function buildHeroStats(value: unknown): AiBriefingDraft["heroStats"] {
  const list = pickArray(value)
    .map((item) => {
      const stat = asRecord(item);
      return {
        label: pickText(stat.label, "", 24),
        value: pickText(stat.value, "", 48),
        detail: pickText(stat.detail, "", 80),
      };
    })
    .filter((stat) => Boolean(stat.label && stat.value))
    .slice(0, 4);
  while (list.length < 4) {
    list.push(HERO_STAT_DEFAULTS[list.length]!);
  }
  return list;
}

const HIGHLIGHT_DEFAULTS = Array.from({ length: 4 }, (_, index) => ({
  name: `待补充地标 ${index + 1}`,
  nameEn: "",
  city: "待核实",
  oneLiner: "模型本次输出不完整，此条目为安全占位，可刷新重新生成完整地标。",
}));

function buildHighlights(value: unknown): AiBriefingDraft["iconicHighlights"] {
  const list = pickArray(value)
    .map((item) => {
      const highlight = asRecord(item);
      const name = pickText(highlight.name, "", 80);
      if (!name) return null;
      return {
        name,
        nameEn: pickText(highlight.nameEn, "", 120) || undefined,
        city: pickText(highlight.city, "", 80) || undefined,
        oneLiner: pickText(
          highlight.oneLiner,
          "模型本次未给出点睛之笔，可刷新重新生成。",
          200,
        ),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    // Single-row gallery: never render more than four "初见山河" cards.
    .slice(0, 4);
  while (list.length < 4) {
    list.push(HIGHLIGHT_DEFAULTS[list.length]!);
  }
  return list;
}

function buildPracticalInfo(value: unknown): AiBriefingDraft["practicalInfo"] {
  const raw = asRecord(value);
  return {
    visaPolicy: pickText(
      raw.visaPolicy,
      "签证政策请以中国驻当地使领馆最新公告为准。",
      200,
    ),
    powerPlug: pickText(raw.powerPlug, "插座与电压请出发前核实。", 160),
    tippingHabit: pickText(raw.tippingHabit, "小费习惯请以当地约定为准。", 160),
    emergencyNumber: pickText(
      raw.emergencyNumber,
      "紧急号码请以当地官方公布为准。",
      120,
    ),
  };
}

function buildFoods(value: unknown): AiBriefingDraft["signatureFoods"] {
  // Accept `foods / dishes / cuisine / signatureDishes / restaurants` aliases
  // and `title / summary / reason` item keys, so a naming mismatch alone can
  // never produce the safe-placeholder cards.
  const foods = normaliseFoods(value);
  while (foods.length < 3) {
    foods.push({
      name: `当地风味 ${foods.length + 1}`,
      description: "模型本次输出不完整，此处为安全占位，可点击刷新重新生成。",
    });
  }
  return foods.slice(0, 4);
}

function buildTaboos(value: unknown): string[] {
  const taboos = pickArray(value)
    .map((item) => pickText(item, "", 200))
    .filter(Boolean)
    .slice(0, 8);
  while (taboos.length < 3) {
    taboos.push("尊重当地宗教与公共礼仪；具体禁忌请以官方与在地信息为准。");
  }
  return taboos;
}

/** Build the four padded chapters shared by both split requests. */
function buildDeepDive(value: unknown): AiBriefingDraft["deepDive"] {
  const raw = asRecord(value);
  return {
    geographyAndEndowment: padToMin(
      pickText(raw.geographyAndEndowment, "", 8000),
      180,
      GEO_FALLBACK,
    ),
    currentStatus: padToMin(
      pickText(raw.currentStatus, "", 8000),
      120,
      CURRENT_FALLBACK,
    ),
    historicalEvolution: padToMin(
      pickText(raw.historicalEvolution, "", 8000),
      120,
      HISTORY_FALLBACK,
    ),
    futureOutlook: padToMin(
      pickText(raw.futureOutlook, "", 8000),
      80,
      FUTURE_FALLBACK,
    ),
  };
}

/**
 * Coerce a partial / loosely-valid model object into the full briefing draft.
 * Missing secondary fields are filled with safe placeholders so a single
 * absent field never discards an otherwise useful generation.
 */
export function lenientBriefingDraft(
  value: unknown,
  query: string,
): AiBriefingDraft | null {
  const raw = asRecord(value);
  if (!Object.keys(raw).length) return null;
  const hasSignal = [
    "countryName",
    "countryCode",
    "deepDive",
    "summary",
    "heroStats",
    "capital",
  ].some((key) => key in raw);
  if (!hasSignal) return null;

  const countryName = pickText(raw.countryName, query, 80);
  const nameEn = pickText(raw.nameEn, countryName, 120);
  const rawCode = pickText(raw.countryCode, "", 4).toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCode) ? rawCode : "XX";
  const rawCurrency = pickText(raw.currencyCode, "", 4).toUpperCase();
  const currencyCode = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : "USD";
  const rawTimezone = pickText(raw.timezone, "", 60);
  let timezone = "UTC";
  if (rawTimezone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: rawTimezone }).format(
        new Date(),
      );
      timezone = rawTimezone;
    } catch {
      timezone = "UTC";
    }
  }
  const rate = Number(raw.exchangeRateToCNY);
  const exchangeRateToCNY =
    Number.isFinite(rate) && rate > 0 && rate <= 100_000 ? rate : 1;
  const accentRaw = pickText(raw.accent, "", 10);
  const accent = /^#[0-9a-fA-F]{6}$/.test(accentRaw) ? accentRaw : undefined;

  const deepDiveRaw = asRecord(raw.deepDive);
  const candidate = {
    countryName,
    countryCode,
    nameEn,
    capital: pickText(raw.capital, "", 60) || undefined,
    summary: pickText(raw.summary, "", 120) || undefined,
    accent,
    timezone,
    currencyCode,
    exchangeRateToCNY,
    religion: pickText(raw.religion, "当地主流信仰（以官方统计为准）", 200),
    geography: buildGeography(raw.geography),
    heroStats: buildHeroStats(raw.heroStats),
    iconicHighlights: buildHighlights(raw.iconicHighlights),
    practicalInfo: buildPracticalInfo(raw.practicalInfo),
    customsAndTaboos: buildTaboos(raw.customsAndTaboos),
    signatureFoods: buildFoods(
      raw.signatureFoods ??
        raw.foods ??
        raw.dishes ??
        raw.cuisine ??
        raw.signatureDishes ??
        raw.restaurants,
    ),
    deepDive: buildDeepDive(deepDiveRaw),
  };

  const parsed = AiCountryBriefingSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Strip optional fields that could still fail the final full-schema parse. */
export function sanitiseFinalBriefing(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...input };
  const accent = typeof next.accent === "string" ? next.accent.trim() : "";
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) delete next.accent;
  if (Array.isArray(next.heroStats)) next.heroStats = next.heroStats.slice(0, 5);
  if (Array.isArray(next.iconicHighlights)) {
    next.iconicHighlights = next.iconicHighlights.slice(0, 4);
  }
  if (Array.isArray(next.customsAndTaboos)) {
    next.customsAndTaboos = next.customsAndTaboos.slice(0, 12);
  }
  if (Array.isArray(next.signatureFoods)) {
    next.signatureFoods = next.signatureFoods.slice(0, 12);
  }
  return next;
}


/* ------------------------------------------------------------------ */
/* Split-request lenient coercion (concurrent A/B pipeline)            */
/* ------------------------------------------------------------------ */

/** Lenient coercion for request A (metadata, no deep-dive). */
export function lenientBriefingMeta(
  value: unknown,
  query: string,
): AiBriefingMetaDraft | null {
  const draft = lenientBriefingDraft(value, query);
  if (!draft) return null;
  const { deepDive: _deepDive, ...meta } = draft;
  return meta;
}

/**
 * Lenient coercion for request B. Accepts either `{ deepDive: {...} }` or a
 * full briefing object (useful when the provider/model reuses one shape).
 */
export function lenientDeepDiveEnvelope(
  value: unknown,
): AiDeepDiveEnvelope | null {
  const raw = asRecord(value);
  const nested = asRecord(raw.deepDive);
  const source = Object.keys(nested).length > 0 ? nested : raw;
  const hasSignal = [
    "geographyAndEndowment",
    "currentStatus",
    "historicalEvolution",
    "futureOutlook",
  ].some((key) => key in source);
  if (!hasSignal) return null;
  return { deepDive: buildDeepDive(source) };
}
