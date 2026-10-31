import { z } from "zod";
import {
  AttractionAtomSchema,
  RestaurantAtomSchema,
  type AtomFocus,
  type AtomGranularity as PublicAtomGranularity,
  type AtomResearchHit,
  type AtomSource,
  type AttractionAtom,
  type CompleteAtomRequest,
  type DestinationAtom,
  type RestaurantAtom,
} from "@/types/atom";
import type { GeoEntity } from "@/types/schema";
import type { AiResearchHit } from "@/types/ai";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { chatJson, researchToContext, searchWeb } from "@/lib/server/llm";
import {
  atomCacheStore,
  attractionCacheKey,
  readAtomsCache,
  restaurantCacheKey,
  writeAtomsCache,
} from "@/lib/server/atoms-cache";
import { calibrateAtomCoords } from "@/lib/server/geocode";
import {
  ARCHIVE_NAME_INDEX,
  ATOM_ARCHIVE,
  findArchiveEntry,
  type AtomArchiveEntry,
} from "@/lib/atoms/archive";
import { haversineKm } from "@/lib/geo";
import {
  atomMatchesArea,
  canonicalCountry,
  cityScopeFor,
  countryFromText,
  parseCityArea,
} from "@/lib/atoms/scope";
import {
  atomId,
  atomToGeoEntity,
  dedupeAtoms,
  imageUrlsFor,
  normaliseKey,
  visualThemeFor,
} from "@/lib/atoms/atom-utils";
import {
  ATTRACTION_ATOM_SYSTEM,
  COMPLETE_ATTRACTION_SYSTEM,
  COMPLETE_RESTAURANT_SYSTEM,
  PASTE_ATOM_SYSTEM,
  RESTAURANT_ATOM_SYSTEM,
  attractionAtomUserPrompt,
  completeAtomUserPrompt,
  pasteAtomUserPrompt,
  restaurantAtomUserPrompt,
} from "@/lib/server/atom-prompts";

export class AtomRequestError extends Error {
  status: number;
  code = "ATOM_REQUEST_INVALID";
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* Result contracts                                                    */
/* ------------------------------------------------------------------ */

export type AtomEngineMeta = {
  configured: boolean;
  tavily: boolean;
  model?: string;
  geocoded?: number;
};

export type AttractionGenerationResult = {
  source: AtomSource;
  cached: boolean;
  atoms: DestinationAtom[];
  attractions: AttractionAtom[];
  restaurants: RestaurantAtom[];
  entities: GeoEntity[];
  notice?: string;
  research?: AtomResearchHit[];
  elapsedMs: number;
  cacheStore?: "supabase" | "file";
  engine: AtomEngineMeta;
};

export type RestaurantGenerationResult = {
  source: AtomSource;
  cached: boolean;
  atoms: RestaurantAtom[];
  attractions: AttractionAtom[];
  restaurants: RestaurantAtom[];
  entities: GeoEntity[];
  notice?: string;
  research?: AtomResearchHit[];
  elapsedMs: number;
  cacheStore?: "supabase" | "file";
  engine: AtomEngineMeta;
};

/* ------------------------------------------------------------------ */
/* Loose model drafts (validate the model, not the user)               */
/* ------------------------------------------------------------------ */

const LooseText = z.union([z.string(), z.number(), z.null()]).optional();
const LooseNumber = z
  .union([z.number(), z.string(), z.null()])
  .optional();

const SentimentDraftSchema = z.object({
  tag: LooseText,
  countText: LooseText,
  sentiment: LooseText,
});

const AttractionDraftSchema = z.object({
  name: z.string().trim().min(1).max(160),
  nameEn: LooseText,
  city: LooseText,
  country: LooseText,
  countryCode: LooseText,
  lat: LooseNumber,
  lng: LooseNumber,
  address: LooseText,
  categoryLabel: LooseText,
  summary: LooseText,
  ticketInfo: LooseText,
  openingHours: LooseText,
  durationHours: LooseNumber,
  bestTimeToVisit: LooseText,
  routeSuggestion: LooseText,
  historicalBackground: LooseText,
  precautions: LooseText,
  highlights: z.array(z.string()).max(10).optional().nullable(),
  rating: LooseNumber,
  images: z.array(z.string()).max(8).optional().nullable(),
  tags: z.array(z.string()).max(12).optional().nullable(),
});

const RestaurantDraftSchema = z.object({
  name: z.string().trim().min(1).max(160),
  nameEn: LooseText,
  city: LooseText,
  country: LooseText,
  countryCode: LooseText,
  lat: LooseNumber,
  lng: LooseNumber,
  address: LooseText,
  categoryLabel: LooseText,
  summary: LooseText,
  googleRating: LooseNumber,
  overallScore: LooseNumber,
  priceLevel: LooseText,
  cuisine: LooseText,
  signatureDish: LooseText,
  sentimentTags: z.array(SentimentDraftSchema).max(10).optional().nullable(),
  summaryEvaluation: LooseText,
  openingHours: LooseText,
  durationHours: LooseNumber,
  images: z.array(z.string()).max(8).optional().nullable(),
  tags: z.array(z.string()).max(12).optional().nullable(),
});

type AttractionDraft = z.infer<typeof AttractionDraftSchema>;
type RestaurantDraft = z.infer<typeof RestaurantDraftSchema>;

const AttractionEnvelopeSchema = z
  .object({
    attractions: z.array(AttractionDraftSchema).max(14).optional(),
    atoms: z.array(AttractionDraftSchema).max(14).optional(),
  })
  .refine(
    (value) => Boolean(value.attractions?.length || value.atoms?.length),
    "缺少 attractions 数组",
  );

const RestaurantEnvelopeSchema = z
  .object({
    restaurants: z.array(RestaurantDraftSchema).max(14).optional(),
    atoms: z.array(RestaurantDraftSchema).max(14).optional(),
  })
  .refine(
    (value) => Boolean(value.restaurants?.length || value.atoms?.length),
    "缺少 restaurants 数组",
  );

const PasteEnvelopeSchema = z.object({
  attractions: z.array(AttractionDraftSchema).max(14).optional(),
  restaurants: z.array(RestaurantDraftSchema).max(12).optional(),
});

const CompleteAttractionEnvelopeSchema = z
  .object({
    atom: AttractionDraftSchema.optional(),
  })
  .or(AttractionDraftSchema);

const CompleteRestaurantEnvelopeSchema = z
  .object({
    atom: RestaurantDraftSchema.optional(),
  })
  .or(RestaurantDraftSchema);

/* ------------------------------------------------------------------ */
/* Normalisation helpers                                               */
/* ------------------------------------------------------------------ */

function text(value: unknown, fallback: string, max: number) {
  if (typeof value === "string" && value.trim()) {
    return value.trim().slice(0, max);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value).slice(0, max);
  }
  return fallback;
}

function optionalText(value: unknown, max: number): string | undefined {
  if (typeof value === "string" && value.trim()) {
    return value.trim().slice(0, max);
  }
  return undefined;
}

function number(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function halfStep(value: unknown, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  const clamped = Math.min(24, Math.max(0.5, parsed));
  return Math.max(0.5, Math.round(clamped * 2) / 2);
}

function countryCodeOf(
  value: unknown,
  fallback?: string,
): string | undefined {
  const code =
    typeof value === "string" ? value.trim().toUpperCase() : "";
  if (/^[A-Z]{2}$/.test(code)) return code;
  if (fallback && /^[A-Z]{2}$/.test(fallback.toUpperCase())) {
    return fallback.toUpperCase();
  }
  return undefined;
}

function cleanUrl(value: unknown) {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.hostname.endsWith(".invalid")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function cleanImages(value: unknown, seed: string, theme: string) {
  const list = Array.isArray(value)
    ? value
        .map(cleanUrl)
        .filter((entry): entry is string => Boolean(entry))
        .slice(0, 3)
    : [];
  if (list.length) return list;
  return imageUrlsFor(
    theme as Parameters<typeof imageUrlsFor>[0],
    seed,
    2,
  );
}

function cleanList(value: unknown, max: number) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, max);
}

function normaliseSentiment(raw: z.infer<typeof SentimentDraftSchema>) {
  const tag = text(raw.tag, "", 24);
  if (!tag) return null;
  const countText = text(raw.countText, "100+", 20).replace(/\s+/g, "");
  // The schema requires a concrete magnitude; a model saying "很多" must not
  // turn the whole generation into a validation failure.
  const withDigits = /\d/.test(countText) ? countText : "100+";
  const flag = text(raw.sentiment, "", 20).toLowerCase();
  let sentiment: "positive" | "negative";
  if (/pos|正|好|good|like|推荐/.test(flag)) sentiment = "positive";
  else if (/neg|负|差|bad|dislike|避雷/.test(flag)) sentiment = "negative";
  else if (/差|慢|贵|排队|拥挤|脏|吵|冷|难吃|一般|不佳|坑|避雷/.test(tag)) {
    sentiment = "negative";
  } else sentiment = "positive";
  return { tag, countText: withDigits, sentiment };
}

function ensureSentimentBalance(
  tags: Array<{ tag: string; countText: string; sentiment: "positive" | "negative" }>,
) {
  const next = [...tags];
  if (!next.some((tag) => tag.sentiment === "positive")) {
    next.unshift({ tag: "值得一试", countText: "100+", sentiment: "positive" });
  }
  if (!next.some((tag) => tag.sentiment === "negative")) {
    next.push({ tag: "需现场确认", countText: "50+", sentiment: "negative" });
  }
  while (next.length < 3) {
    next.push({ tag: "本地人常去", countText: "200+", sentiment: "positive" });
  }
  return next.slice(0, 6);
}

type NormaliseContext = {
  destination: string;
  country?: string;
  countryCode?: string;
  city?: string;
  source: "ai" | "paste" | "archive";
};

function normaliseAttraction(
  draft: AttractionDraft,
  ctx: NormaliseContext,
): AttractionAtom {
  const name = draft.name.trim();
  const city = text(draft.city, ctx.city ?? "目的地", 80);
  const country = text(draft.country, ctx.country ?? ctx.destination, 80);
  const theme = visualThemeFor({ kind: "attraction", country, city });
  const images = cleanImages(draft.images, `${name}|${city}`, theme);
  const now = new Date().toISOString();
  return AttractionAtomSchema.parse({
    id: atomId("attraction", ctx.destination, name),
    kind: "attraction",
    name,
    nameEn: optionalText(draft.nameEn, 140),
    destination: ctx.destination,
    city,
    country,
    countryCode: countryCodeOf(draft.countryCode, ctx.countryCode),
    lat: number(draft.lat, 0, -90, 90),
    lng: number(draft.lng, 0, -180, 180),
    address: optionalText(draft.address, 300),
    categoryLabel: text(draft.categoryLabel, "城市地标 · 现场核验", 80),
    summary: text(
      draft.summary,
      `${name} 是 ${city} 值得专门安排的一站，建议结合当日动线预留时间。`,
      320,
    ),
    ticketInfo: text(
      draft.ticketInfo,
      "以现场公示为准；热门时段建议提前在官方渠道预约。",
      400,
    ),
    openingHours: text(draft.openingHours, "以现场公示为准", 260),
    durationHours: halfStep(draft.durationHours, 1.5),
    bestTimeToVisit: text(
      draft.bestTimeToVisit,
      "开门后 1 小时内或闭馆前 1.5 小时，避开正午团队高峰。",
      220,
    ),
    routeSuggestion: text(
      draft.routeSuggestion,
      `与 ${city} 同城相邻点位串联，建议放在当天第 1–2 站，减少折返。`,
      320,
    ),
    historicalBackground: text(
      draft.historicalBackground,
      `${name} 的详细历史资料暂未核验完整。建议到访前查阅官方说明与当地导览，避免把攻略里的二手描述当作史实；现场的建筑细节与展陈通常会给出更可靠的线索。`,
      1600,
    ),
    precautions: text(
      draft.precautions,
      "注意着装与开放时间；人多处保管好随身物品，拒绝主动搭讪的“导游”与高价快速通道。",
      600,
    ),
    highlights: cleanList(draft.highlights, 6),
    rating:
      draft.rating === undefined || draft.rating === null
        ? undefined
        : number(draft.rating, 4.5, 0, 5),
    images,
    tags: cleanList(draft.tags, 10),
    source: ctx.source,
    createdAt: now,
  });
}

function normaliseRestaurant(
  draft: RestaurantDraft,
  ctx: NormaliseContext,
): RestaurantAtom {
  const name = draft.name.trim();
  const city = text(draft.city, ctx.city ?? "目的地", 80);
  const country = text(draft.country, ctx.country ?? ctx.destination, 80);
  const theme = visualThemeFor({ kind: "restaurant", country, city });
  const images = cleanImages(draft.images, `${name}|${city}`, theme);
  const googleRating = number(draft.googleRating, 4.3, 0, 5);
  const overallScore =
    draft.overallScore === undefined || draft.overallScore === null
      ? Math.round(Math.min(100, googleRating * 18 + 8))
      : number(draft.overallScore, 85, 0, 100);
  const rawTags = Array.isArray(draft.sentimentTags)
    ? draft.sentimentTags
        .map(normaliseSentiment)
        .filter(
          (
            tag,
          ): tag is {
            tag: string;
            countText: string;
            sentiment: "positive" | "negative";
          } => Boolean(tag),
        )
    : [];
  const sentimentTags = ensureSentimentBalance(rawTags);
  const summary = text(
    draft.summary,
    `${name} 是 ${city} 值得预留一顿饭时间的餐厅。`,
    320,
  );
  const now = new Date().toISOString();
  return RestaurantAtomSchema.parse({
    id: atomId("restaurant", ctx.destination, name),
    kind: "restaurant",
    name,
    nameEn: optionalText(draft.nameEn, 140),
    destination: ctx.destination,
    city,
    country,
    countryCode: countryCodeOf(draft.countryCode, ctx.countryCode),
    lat: number(draft.lat, 0, -90, 90),
    lng: number(draft.lng, 0, -180, 180),
    address: optionalText(draft.address, 300),
    categoryLabel: text(draft.categoryLabel, "当地人气餐厅", 80),
    summary,
    googleRating,
    overallScore,
    priceLevel: ["¥", "¥¥", "¥¥¥", "¥¥¥¥"].includes(
      text(draft.priceLevel, "", 8),
    )
      ? (text(draft.priceLevel, "¥¥", 8) as RestaurantAtom["priceLevel"])
      : undefined,
    cuisine: optionalText(draft.cuisine, 60),
    signatureDish: optionalText(draft.signatureDish, 120),
    sentimentTags,
    summaryEvaluation: text(
      draft.summaryEvaluation,
      `${summary} 口碑字段来自公开评价的保守归纳，建议到店前复核排队与营业时间。`,
      320,
    ),
    openingHours: optionalText(draft.openingHours, 260),
    durationHours: halfStep(draft.durationHours, 1.5),
    images,
    tags: cleanList(draft.tags, 10),
    source: ctx.source,
    createdAt: now,
  });
}

/* ------------------------------------------------------------------ */
/* Offline composition                                                 */
/* ------------------------------------------------------------------ */

function cloneAtom<T extends DestinationAtom>(atom: T, source: AtomSource): T {
  return { ...atom, source } as T;
}

function areaMatches(atom: DestinationAtom, area?: string) {
  if (!area?.trim()) return true;
  const needle = normaliseKey(area);
  if (!needle) return true;
  return [atom.city, atom.address ?? "", atom.name, atom.categoryLabel].some(
    (value) => normaliseKey(value).includes(needle),
  );
}

function filterByArea<T extends DestinationAtom>(atoms: T[], area?: string) {
  if (!area?.trim()) return atoms;
  const parsed = parseCityArea(area);
  const filtered = atoms.filter((atom) =>
    parsed.area
      ? atomMatchesArea(atom, parsed.area, parsed.city)
      : areaMatches(atom, area),
  );
  // A too-narrow area ("苏丹艾哈迈德") should not produce an empty library.
  return filtered.length ? filtered : atoms;
}

/**
 * Narrow AI/cache results to the requested city/area. Area aliases such as
 * 东山区 → Higashiyama are translated by `atomMatchesArea`.
 */
function filterAtomsByFocus<T extends DestinationAtom>(
  atoms: T[],
  destination: string,
  cityOrArea?: string,
) {
  const source = cityOrArea?.trim() || destination;
  const parsed = parseCityArea(source);
  if (parsed.area) {
    const matched = atoms.filter((atom) =>
      atomMatchesArea(atom, parsed.area!, parsed.city),
    );
    if (matched.length) return matched;
  }
  if (parsed.city) {
    const matched = atoms.filter(
      (atom) => normaliseKey(atom.city) === normaliseKey(parsed.city!),
    );
    if (matched.length) return matched;
  }
  return atoms;
}

/* ------------------------------------------------------------------ */
/* Three-level search granularity                                      */
/* ------------------------------------------------------------------ */

/**
 * Module 4 expansion: country/region → city/area → exact landmark.
 *
 * The same `/api/atoms/*` contract serves all three levels. We classify the
 * free-text query, narrow archive atoms to the requested city/area, and for a
 * landmark query return the exact atom plus 3–5 nearby same-area companions.
 */
export type AtomGranularity = "country" | "city" | "area" | "landmark";

function archiveEntriesContaining(atom: DestinationAtom) {
  return (
    ATOM_ARCHIVE.find(
      (entry) =>
        entry.attractions.some((candidate) => candidate.id === atom.id) ||
        entry.restaurants.some((candidate) => candidate.id === atom.id),
    ) ?? null
  );
}

/** Resolve「日本」「京都」「岚山」「伏见稻荷大社」to the right archive entry. */
function resolveArchiveContext(destination: string): AtomArchiveEntry | null {
  const direct = findArchiveEntry(destination);
  if (direct) return direct;
  const landmark = findArchiveAtom(destination);
  if (landmark) return archiveEntriesContaining(landmark);
  // Area-level queries such as「岚山」are not archive aliases and may be too
  // short for the landmark index; match them against atom names/addresses.
  const needle = normaliseKey(destination);
  if (!needle) return null;
  return (
    ATOM_ARCHIVE.find((entry) =>
      [...entry.attractions, ...entry.restaurants].some((atom) =>
        [atom.name, atom.address ?? "", atom.city, atom.categoryLabel].some(
          (field) => normaliseKey(field).includes(needle),
        ),
      ),
    ) ?? null
  );
}

function archiveCities(entry: AtomArchiveEntry) {
  return Array.from(
    new Set(
      [...entry.attractions, ...entry.restaurants]
        .map((atom) => atom.city)
        .filter(Boolean),
    ),
  );
}

function matchedArchiveCities(destination: string, entry: AtomArchiveEntry) {
  const needle = normaliseKey(destination);
  return archiveCities(entry).filter((city) => {
    const key = normaliseKey(city);
    return Boolean(key) && (needle.includes(key) || key.includes(needle));
  });
}

function atomGranularity(
  destination: string,
  archive: AtomArchiveEntry | null,
  landmark: DestinationAtom | null,
): AtomGranularity {
  if (landmark) return "landmark";
  if (!archive) return "city";
  // 京都东山区 / 京都岚山 / 伊斯坦布尔法提赫区 are area-level, not a whole
  // city. `parseCityArea` translates the Chinese district to archive keywords.
  if (parseCityArea(destination).area) return "area";
  const needle = normaliseKey(destination);
  const cities = matchedArchiveCities(destination, archive);
  if (cities.length >= 2) return "country";

  // A region query can name an area alias that is not one of the archive's
  // city keys (e.g. 「伊斯坦布尔 + 卡帕多奇亚」→ 格雷梅). Treat that as a
  // country/region expansion instead of silently narrowing to one city.
  const cityKeys = new Set(archiveCities(archive).map(normaliseKey));
  const countryKeys = new Set([
    normaliseKey(archive.destination),
    normaliseKey(archive.country),
    archive.countryCode.toLowerCase(),
  ]);
  const regionHits = archive.aliases.filter((alias) => {
    const key = normaliseKey(alias);
    return (
      key &&
      needle.includes(key) &&
      !cityKeys.has(key) &&
      !countryKeys.has(key)
    );
  });
  if (cities.length === 1 && regionHits.length) return "country";
  if (cities.length === 0 && regionHits.length) return "area";
  if (cities.length === 1) return "city";
  if (
    needle === normaliseKey(archive.destination) ||
    needle === normaliseKey(archive.country) ||
    needle === archive.countryCode.toLowerCase()
  ) {
    return "country";
  }
  return "area";
}

/**
 * Public description of a free-text query for the API response. The UI uses
 * `granularity` to label single-point vs city vs country, and `focus` to move
 * the city filter / pin the exact landmark after a fetch.
 */
export function classifyAtomQuery(destination: string): {
  granularity: PublicAtomGranularity;
  focus: AtomFocus;
} {
  const archive = resolveArchiveContext(destination);
  const landmark = isArchiveAlias(destination)
    ? findArchiveAtomExact(destination)
    : findArchiveAtom(destination);
  const internal = atomGranularity(destination, archive, landmark);
  const parsed = parseCityArea(destination);
  const cities = archive ? matchedArchiveCities(destination, archive) : [];
  const city =
    internal === "country"
      ? undefined
      : parsed.city ??
        landmark?.city ??
        (cities.length === 1 ? cities[0] : undefined);
  const area =
    internal === "area"
      ? parsed.area ?? (destination.trim().length <= 12 ? destination.trim() : undefined)
      : undefined;
  const country = canonicalCountry(
    parsed.country ??
      landmark?.country ??
      archive?.country ??
      countryFromText(destination) ??
      "",
  );
  return {
    granularity: internal === "landmark" ? "poi" : internal,
    focus: {
      query: destination,
      country: country || undefined,
      city,
      area,
      matchedName: landmark?.name,
      itemKind: landmark?.kind,
    },
  };
}

function nearbyAtoms<T extends DestinationAtom>(
  anchor: DestinationAtom,
  candidates: T[],
  limit: number,
) {
  const cityKey = normaliseKey(anchor.city);
  return candidates
    .filter((atom) => atom.id !== anchor.id)
    .filter(
      (atom) => !cityKey || normaliseKey(atom.city) === cityKey,
    )
    .map((atom) => ({
      atom,
      distance: haversineKm(
        { lat: anchor.lat, lng: anchor.lng },
        { lat: atom.lat, lng: atom.lng },
      ),
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.atom);
}

function anchorAttraction(
  archive: AtomArchiveEntry,
  seed: DestinationAtom | null,
  destination: string,
): AttractionAtom | null {
  if (seed?.kind === "attraction") return seed;
  if (seed) {
    return (
      [...archive.attractions]
        .map((atom) => ({
          atom,
          distance: haversineKm(
            { lat: seed.lat, lng: seed.lng },
            { lat: atom.lat, lng: atom.lng },
          ),
        }))
        .sort((a, b) => a.distance - b.distance)
        .at(0)?.atom ?? null
    );
  }
  return archive.attractions.find((atom) => areaMatches(atom, destination)) ?? null;
}

function anchorRestaurant(
  archive: AtomArchiveEntry,
  seed: DestinationAtom | null,
  destination: string,
) {
  if (seed?.kind === "restaurant") return seed;
  if (seed) {
    return (
      [...archive.restaurants]
        .map((atom) => ({
          atom,
          distance: haversineKm(
            { lat: seed.lat, lng: seed.lng },
            { lat: atom.lat, lng: atom.lng },
          ),
        }))
        .sort((a, b) => a.distance - b.distance)
        .at(0)?.atom ?? null
    );
  }
  return archive.restaurants.find((atom) => areaMatches(atom, destination)) ?? null;
}

function selectAttractions(
  archive: AtomArchiveEntry,
  destination: string,
  granularity: AtomGranularity,
  seed: DestinationAtom | null,
  count?: number,
) {
  let result = archive.attractions;
  if (granularity === "landmark") {
    const anchor = anchorAttraction(archive, seed, destination);
    if (anchor) {
      result = [anchor, ...nearbyAtoms(anchor, archive.attractions, 4)];
    }
  } else if (granularity === "city") {
    const cities = matchedArchiveCities(destination, archive);
    const filtered = result.filter((atom) =>
      cities.some((city) => normaliseKey(atom.city) === normaliseKey(city)),
    );
    if (filtered.length) result = filtered;
  } else if (granularity === "area") {
    const parsed = parseCityArea(destination);
    const matched = result.filter((atom) =>
      parsed.area
        ? atomMatchesArea(atom, parsed.area, parsed.city)
        : areaMatches(atom, destination),
    );
    if (matched.length) {
      // Area queries stay precise; only fall back to an anchor + neighbours
      // when the archive has no atom inside the named district.
      result = matched;
    } else {
      const anchor = anchorAttraction(archive, seed, destination);
      if (anchor) {
        result = [anchor, ...nearbyAtoms(anchor, archive.attractions, 4)];
      }
    }
  }
  return count ? result.slice(0, count) : result;
}

function selectRestaurants(
  archive: AtomArchiveEntry,
  destination: string,
  granularity: AtomGranularity,
  seed: DestinationAtom | null,
  count?: number,
) {
  let result = archive.restaurants;
  if (granularity === "landmark") {
    const anchor = anchorRestaurant(archive, seed, destination);
    if (anchor) {
      result = [anchor, ...nearbyAtoms(anchor, archive.restaurants, 4)];
    }
  } else if (granularity === "city") {
    const cities = matchedArchiveCities(destination, archive);
    const filtered = result.filter((atom) =>
      cities.some((city) => normaliseKey(atom.city) === normaliseKey(city)),
    );
    if (filtered.length) result = filtered;
  } else if (granularity === "area") {
    const parsed = parseCityArea(destination);
    const matched = result.filter((atom) =>
      parsed.area
        ? atomMatchesArea(atom, parsed.area, parsed.city)
        : areaMatches(atom, destination),
    );
    if (matched.length) {
      result = matched;
    } else {
      const areaAttraction = anchorAttraction(archive, seed, destination);
      const anchor =
        anchorRestaurant(archive, seed, destination) ??
        (areaAttraction
          ? anchorRestaurant(archive, areaAttraction, destination)
          : null);
      if (anchor) {
        result = [anchor, ...nearbyAtoms(anchor, archive.restaurants, 4)];
      }
    }
  }
  return count ? result.slice(0, count) : result;
}

function granularityNotice(
  destination: string,
  archive: AtomArchiveEntry | null,
  granularity: AtomGranularity,
  expanded: number,
) {
  if (granularity === "landmark") {
    return `🎯 精确定点「${destination}」：已锁定主地标，并扩展 ${expanded} 个同城周边点位。`;
  }
  if (granularity === "country") {
    const cities = archive ? archiveCities(archive).length : 1;
    return `🌍 国家/大区级「${destination}」：已按 ${cities} 个可用城市展开。`;
  }
  if (granularity === "area") {
    return `📍 区域级「${destination}」：已聚焦区域锚点并扩展 ${expanded} 个周边点位。`;
  }
  return `🏙️ 城市级「${destination}」：已聚焦该城市及周边点位。`;
}

function scopeInstruction(
  destination: string,
  granularity: AtomGranularity,
) {
  if (granularity === "country") {
    return `这是国家/大区级查询（${destination}）：请自动展开 2–4 个主要城市，并按城市分配名额，不要只写一座城市。`;
  }
  if (granularity === "city") {
    return `这是城市/行政区级查询（${destination}）：所有点位必须位于该城市或邻近同城区域，不要混入其他国家或远距离城市。`;
  }
  if (granularity === "area") {
    return `这是区域级查询（${destination}）：聚焦该区域 3–5 公里内的点位，并说明它们之间如何串联。`;
  }
  return `这是精确定点查询（${destination}）：先锁定该地标本身的精准原子，再补充 3–5 个同区域宝藏景点或高分餐厅，形成一组可直接排程的原子。`;
}

function jitter(
  center: { lat: number; lng: number },
  seed: string,
  index: number,
) {
  let value = 2166136261;
  const input = `${seed}|${index}`;
  for (let cursor = 0; cursor < input.length; cursor += 1) {
    value ^= input.charCodeAt(cursor);
    value = Math.imul(value, 16777619);
  }
  const magnitude = Math.abs(value);
  const lat = Math.max(
    -84,
    Math.min(84, center.lat + (((magnitude % 80) - 40) / 2000) * 1.4),
  );
  const lng = Math.max(
    -179,
    Math.min(179, center.lng + ((((magnitude >> 5) % 80) - 40) / 2000) * 1.4),
  );
  return { lat, lng };
}

const GENERIC_ATTRACTION_NAMES = [
  "老城核心街区",
  "中央市场",
  "城市博物馆",
  "河畔观景步道",
  "本地工艺街区",
  "山丘日落观景点",
];

const GENERIC_RESTAURANT_NAMES = [
  "市场边的小馆",
  "本地香料厨房",
  "河畔家庭餐厅",
  "老城烘焙与咖啡",
  "屋顶晚餐",
  "街角烤肉摊",
];

function genericAttractions(
  destination: string,
  count: number,
  center: { lat: number; lng: number },
  country?: string,
): AttractionAtom[] {
  const city = destination.split(/[，,·/+]/)[0]?.trim() || destination;
  const now = new Date().toISOString();
  return Array.from({ length: count }, (_, index) => {
    const name = GENERIC_ATTRACTION_NAMES[index % GENERIC_ATTRACTION_NAMES.length]!;
    const coords = jitter(center, destination, index + 1);
    return AttractionAtomSchema.parse({
      id: atomId("attraction", destination, name),
      kind: "attraction",
      name,
      destination,
      city,
      country: country ?? destination,
      lat: coords.lat,
      lng: coords.lng,
      address: "演示坐标，基于目的地中心估算；正式出行前请核验",
      categoryLabel: "离线演示骨架 · 待联网补全",
      summary:
        "未配置 LLM_API_KEY 且该目的地暂无离线精品档案，这是一张用于打通筛选、收藏与导入流程的演示骨架卡。",
      ticketInfo: "以现场公示为准（演示数据）",
      openingHours: "以现场公示为准（演示数据）",
      durationHours: 1.5,
      bestTimeToVisit: "上午开门后或傍晚闭馆前，避开正午团队",
      routeSuggestion: `以 ${city} 中心为锚点，与相邻点位按地图顺序串联，避免折返。`,
      historicalBackground:
        "演示模式没有联网检索，因此不提供具体历史结论。配置 LLM_API_KEY 后，这里会替换为基于真实资料的历史与人文背景；当前请把它当作流程占位，而不是可引用的史料。",
      precautions:
        "演示坐标与营业信息均需核验；出行前查阅官方渠道，热门时段提前预约。",
      highlights: ["演示骨架", "需核验坐标", "可测试导入"],
      images: imageUrlsFor(
        visualThemeFor({ kind: "attraction", country, city }),
        `${destination}|${name}`,
        2,
      ),
      tags: ["演示模式", "待补全", "离线"],
      source: "archive",
      createdAt: now,
    });
  });
}

function genericRestaurants(
  destination: string,
  count: number,
  center: { lat: number; lng: number },
  country?: string,
): RestaurantAtom[] {
  const city = destination.split(/[，,·/+]/)[0]?.trim() || destination;
  const now = new Date().toISOString();
  return Array.from({ length: count }, (_, index) => {
    const name =
      GENERIC_RESTAURANT_NAMES[index % GENERIC_RESTAURANT_NAMES.length]!;
    const coords = jitter(center, destination, index + 41);
    return RestaurantAtomSchema.parse({
      id: atomId("restaurant", destination, name),
      kind: "restaurant",
      destination,
      name,
      city,
      country: country ?? destination,
      lat: coords.lat,
      lng: coords.lng,
      address: "演示坐标，基于目的地中心估算；正式出行前请核验",
      categoryLabel: "离线演示餐厅 · 待联网补全",
      summary:
        "未配置 LLM_API_KEY 且该目的地暂无离线精品档案，这是一张用于测试口碑标签、收藏与导入的演示餐厅卡。",
      googleRating: 4.2,
      overallScore: 78,
      priceLevel: "¥¥",
      cuisine: "本地菜（演示）",
      signatureDish: "招牌菜待补全",
      sentimentTags: [
        { tag: "适合体验", countText: "100+", sentiment: "positive" },
        { tag: "本地人多", countText: "80+", sentiment: "positive" },
        { tag: "信息待核验", countText: "50+", sentiment: "negative" },
      ],
      summaryEvaluation:
        "演示模式不联网抓取评价，红绿标签仅用于验证交互；配置 LLM_API_KEY 后会替换为真实跨平台口碑。",
      openingHours: "以现场公示为准（演示数据）",
      durationHours: 1.5,
      images: imageUrlsFor(
        visualThemeFor({ kind: "restaurant", country, city }),
        `${destination}|${name}`,
        2,
      ),
      tags: ["演示模式", "待补全", "离线"],
      source: "archive",
      createdAt: now,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Offline paste parser                                                */
/* ------------------------------------------------------------------ */

const ATTRACTION_KEYWORD =
  /(教堂|清真寺|寺庙|寺院|神社|大社|宫殿|皇宫|城堡|博物馆|美术馆|公园|国家公园|山|湖|瀑布|峡谷|海滩|岛|广场|市场|市集|街区|古城|遗址|塔|桥|观景|步道|花园|洞穴|温泉|石窟|寺|热气球)/i;
const RESTAURANT_KEYWORD =
  /(餐厅|饭店|餐馆|食堂|小馆|咖啡馆|咖啡|甜品|面包|烤肉|料理|火锅|面馆|酒吧|bistro|restaurant|cafe|coffee)/i;
const HOTEL_KEYWORD = /(酒店|民宿|旅馆|入住|check\s*in|hostel|hotel)/i;
const LEADING_NOISE =
  /^[\s\-–—*•·\d.、)（(【\[]*(?:第[一二三四五六七八九十\d]+天|day\s*\d+|\d{1,2}[:：]\d{2}|上午|下午|中午|晚上|清晨|傍晚|早上|然后|接着|之后|我们|去了|来到|参观|打卡|推荐|必去|first|then|next|去|到|往)[\s:：,，、-]*/i;

function cleanSegment(value: string) {
  let segment = value.trim();
  for (let index = 0; index < 4; index += 1) {
    const next = segment.replace(LEADING_NOISE, "").trim();
    if (next === segment) break;
    segment = next;
  }
  return segment
    .replace(/^[\s\-–—*•·\d.、)（(【\[]+/, "")
    .replace(/[\s,，。；;!?！？、)）】\]]+$/, "")
    .trim();
}

function ruleBasedExtraction(
  rawText: string,
  destination: string,
): { attractions: AttractionAtom[]; restaurants: RestaurantAtom[] } {
  const haystack = rawText.toLowerCase();
  const matched = ARCHIVE_NAME_INDEX.filter((entry) =>
    entry.names.some((name) => {
      const needle = name.toLowerCase().trim();
      return needle.length >= 2 && haystack.includes(needle);
    }),
  ).map((entry) => entry.atom);

  const knownAttractions = dedupeAtoms(
    matched.filter((atom): atom is AttractionAtom => atom.kind === "attraction"),
  );
  const knownRestaurants = dedupeAtoms(
    matched.filter((atom): atom is RestaurantAtom => atom.kind === "restaurant"),
  );

  const archive = findArchiveEntry(destination) ?? findArchiveEntry(rawText);
  const center = archive?.center ?? { lat: 0, lng: 0 };
  const country = archive?.country;
  const now = new Date().toISOString();

  const segments = rawText
    .split(/[\n\r]+|[。；;!?！？]/)
    .map(cleanSegment)
    .filter((segment) => segment.length >= 2 && segment.length <= 42);

  const genericAttractions: AttractionAtom[] = [];
  const genericRestaurants: RestaurantAtom[] = [];
  const knownNames = new Set(
    [...knownAttractions, ...knownRestaurants].map((atom) =>
      normaliseKey(atom.name),
    ),
  );
  const knownEnglishNames = new Set(
    [...knownAttractions, ...knownRestaurants]
      .map((atom) => normaliseKey(atom.nameEn ?? ""))
      .filter(Boolean),
  );

  for (const segment of segments) {
    if (genericAttractions.length >= 6 && genericRestaurants.length >= 4) break;
    if (HOTEL_KEYWORD.test(segment)) continue;
    const key = normaliseKey(segment);
    if (!key || knownNames.has(key)) continue;
    // If the segment mentions an already-matched archive place, don't invent a
    // second generic atom from the same sentence.
    if (
      [...knownNames, ...knownEnglishNames].some(
        (known) => known.length >= 2 && key.includes(known),
      )
    ) {
      continue;
    }

    if (RESTAURANT_KEYWORD.test(segment) && genericRestaurants.length < 4) {
      const name = segment.replace(RESTAURANT_KEYWORD, "").trim() || segment;
      if (name.length < 2 || knownNames.has(normaliseKey(name))) continue;
      knownNames.add(normaliseKey(name));
      const coords = jitter(center, `${destination}|${name}`, 71);
      genericRestaurants.push(
        RestaurantAtomSchema.parse({
          id: atomId("restaurant", destination, name),
          kind: "restaurant",
          name: name.slice(0, 80),
          destination,
          city: archive?.destination ?? destination,
          country: country ?? destination,
          lat: coords.lat,
          lng: coords.lng,
          address: "规则提取 · 坐标与评价待联网核验",
          categoryLabel: "攻略提及 · 口碑待核验",
          summary: "从粘贴文本中按关键词提取的餐厅，基础字段尚未联网补全。",
          googleRating: 4.2,
          overallScore: 78,
          priceLevel: "¥¥",
          sentimentTags: [
            { tag: "文中提及", countText: "1+", sentiment: "positive" },
            { tag: "值得一试", countText: "1+", sentiment: "positive" },
            { tag: "评价待核验", countText: "1+", sentiment: "negative" },
          ],
          summaryEvaluation:
            "规则提取结果：原文只提到名称或场景，正负向标签为占位；配置 LLM_API_KEY 后会重跑真实的跨平台口碑统计。",
          openingHours: "以现场公示为准",
          durationHours: 1.5,
          images: imageUrlsFor(
            visualThemeFor({ kind: "restaurant", country, city: archive?.destination }),
            `${destination}|${name}`,
            2,
          ),
          tags: ["粘贴攻略", "规则提取", "待核验"],
          source: "paste",
          createdAt: now,
        }),
      );
      continue;
    }

    if (ATTRACTION_KEYWORD.test(segment) && genericAttractions.length < 6) {
      const name = segment.slice(0, 40);
      if (name.length < 2) continue;
      knownNames.add(normaliseKey(name));
      const coords = jitter(center, `${destination}|${name}`, 31);
      genericAttractions.push(
        AttractionAtomSchema.parse({
          id: atomId("attraction", destination, name),
          kind: "attraction",
          name,
          destination,
          city: archive?.destination ?? destination,
          country: country ?? destination,
          lat: coords.lat,
          lng: coords.lng,
          address: "规则提取 · 坐标待校准",
          categoryLabel: "攻略提及 · 待联网补全",
          summary: "从粘贴文本中按关键词提取的景点，客观字段尚未联网补全。",
          ticketInfo: "以现场公示为准",
          openingHours: "以现场公示为准",
          durationHours: 1.5,
          bestTimeToVisit: "上午开门后或傍晚闭馆前，避开正午团队",
          routeSuggestion: "原文未给出动线，建议与同城相邻点位按地图顺序串联。",
          historicalBackground:
            "规则提取只识别了名称与上下文，没有可靠的历史资料。请勿把这段占位文字当作史实；配置 LLM_API_KEY 后会补全 160–320 字的深度背景。",
          precautions: "请核验开放时间、门票与着装要求；热门时段提前预约。",
          highlights: ["文中提及", "待核验"],
          images: imageUrlsFor(
            visualThemeFor({ kind: "attraction", country, city: archive?.destination }),
            `${destination}|${name}`,
            2,
          ),
          tags: ["粘贴攻略", "规则提取", "待核验"],
          source: "paste",
          createdAt: now,
        }),
      );
    }
  }

  return {
    attractions: dedupeAtoms([...knownAttractions, ...genericAttractions]).slice(0, 10),
    restaurants: dedupeAtoms([...knownRestaurants, ...genericRestaurants]).slice(0, 6),
  };
}

/* ------------------------------------------------------------------ */
/* Cache + engine helpers                                              */
/* ------------------------------------------------------------------ */

function researchPayload(hits: AiResearchHit[]): AtomResearchHit[] {
  return hits.slice(0, 5).map((hit) => ({
    title: hit.title.slice(0, 160),
    url: hit.url,
    content: hit.content.slice(0, 600),
  }));
}

function engineMeta(
  config: Awaited<ReturnType<typeof resolveAiConfig>>,
  geocoded?: number,
): AtomEngineMeta {
  return {
    configured: Boolean(config.apiKey),
    tavily: Boolean(config.tavilyKey),
    model: config.apiKey ? config.model : undefined,
    geocoded,
  };
}

function archiveNotice(entry: AtomArchiveEntry, kind: "attraction" | "restaurant") {
  return `📦 命中「${entry.destination}」离线精品${kind === "attraction" ? "景点" : "餐厅"}档案 · 零 Token。配置 LLM_API_KEY 可解锁全球任意目的地实时生成。`;
}

function cachedNotice(store: "supabase" | "file", kind: "attraction" | "restaurant") {
  return `⚡ 已命中${store === "supabase" ? " Supabase 云端" : "服务端本地 .data/atoms.json"}缓存 · 零 Token、零等待。`;
}

async function safeWriteCache(
  key: string,
  kind: "attraction" | "restaurant" | "mixed",
  atoms: DestinationAtom[],
  meta: { destination: string; city?: string },
) {
  try {
    await writeAtomsCache(key, kind, atoms, meta);
  } catch (error) {
    console.warn("[atoms] cache write failed", error);
  }
}

/**
 * Coordinate calibration calls an external geocoder. A network hiccup must not
 * discard the atoms the model already produced (and the user already paid for).
 */
async function safeCalibrate<T extends DestinationAtom>(
  atoms: T[],
  options: { maxLookups?: number } = {},
): Promise<{ atoms: T[]; geocoded: number }> {
  try {
    return await calibrateAtomCoords(atoms, options);
  } catch (error) {
    console.warn("[atoms] coordinate calibration failed, keeping model coords", error);
    return { atoms, geocoded: 0 };
  }
}

/* ---- Lenient envelope coercion (partial-schema fallback) ---- */

function hasNamedItems(list: unknown): Record<string, unknown>[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).name === "string" &&
        String((item as Record<string, unknown>).name).trim().length > 0,
    )
    .slice(0, 14);
}

function lenientAttractionEnvelope(
  value: unknown,
): z.infer<typeof AttractionEnvelopeSchema> | null {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  const list = Array.isArray(value)
    ? value
    : record
      ? Array.isArray(record.attractions)
        ? record.attractions
        : Array.isArray(record.atoms)
          ? record.atoms
          : null
      : null;
  const attractions = hasNamedItems(list);
  return attractions.length
    ? ({ attractions } as z.infer<typeof AttractionEnvelopeSchema>)
    : null;
}

function lenientRestaurantEnvelope(
  value: unknown,
): z.infer<typeof RestaurantEnvelopeSchema> | null {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  const list = Array.isArray(value)
    ? value
    : record
      ? Array.isArray(record.restaurants)
        ? record.restaurants
        : Array.isArray(record.atoms)
          ? record.atoms
          : null
      : null;
  const restaurants = hasNamedItems(list);
  return restaurants.length
    ? ({ restaurants } as z.infer<typeof RestaurantEnvelopeSchema>)
    : null;
}

function lenientPasteEnvelope(
  value: unknown,
): z.infer<typeof PasteEnvelopeSchema> | null {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  if (!record) return null;
  const attractions = hasNamedItems(record.attractions);
  const restaurants = hasNamedItems(record.restaurants);
  if (!attractions.length && !restaurants.length) return null;
  return { attractions, restaurants } as z.infer<typeof PasteEnvelopeSchema>;
}

function lenientCompleteDraft(
  value: unknown,
): z.infer<typeof CompleteAttractionEnvelopeSchema> | null {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  if (!record) return null;
  const atom =
    record.atom && typeof record.atom === "object" && !Array.isArray(record.atom)
      ? (record.atom as Record<string, unknown>)
      : record;
  if (!Object.keys(atom).length) return null;
  // `name` is intentionally allowed to be missing here: the caller already
  // knows the user-supplied place name and backfills it before normalisation.
  return { atom } as unknown as z.infer<typeof CompleteAttractionEnvelopeSchema>;
}

/* ------------------------------------------------------------------ */
/* Attractions                                                         */
/* ------------------------------------------------------------------ */

type GenerateAttractionsInput = {
  destination: string;
  mode: "search" | "paste";
  rawText?: string;
  forceRefresh?: boolean;
  country?: string;
  theme?: string;
  count?: number;
};

export async function generateAttractionAtoms(
  input: GenerateAttractionsInput,
): Promise<AttractionGenerationResult> {
  const started = Date.now();
  const destination = input.destination.trim();
  if (!destination) throw new AtomRequestError("请输入目的地", 400);
  const config = await resolveAiConfig();
  const engine = engineMeta(config);
  const archive = resolveArchiveContext(
    [destination, input.theme, input.country].filter(Boolean).join(" "),
  );
  // A region alias such as「卡帕多奇亚」is not itself a single landmark; keep
  // partial landmark matching for names, but let aliases resolve as areas.
  const landmark = isArchiveAlias(destination)
    ? findArchiveAtomExact(destination)
    : findArchiveAtom(destination);
  const granularity = atomGranularity(destination, archive, landmark);
  // Latency budget: 5–6 core landmarks only.
  const count = input.count && input.count > 0 ? Math.min(8, input.count) : 6;

  /* ---------------------------- paste mode --------------------------- */
  if (input.mode === "paste") {
    const rawText = input.rawText?.trim() ?? "";
    if (rawText.length < 12) {
      throw new AtomRequestError(
        "请粘贴至少 12 个字的攻略文本，AI 才能拆解出地点",
        400,
      );
    }

    if (config.apiKey) {
      try {
        const research = await searchWeb(
          `${destination} 攻略 ${rawText.slice(0, 80)}`,
          3,
        );
        const draft = await chatJson({
          system: PASTE_ATOM_SYSTEM,
          user: pasteAtomUserPrompt(destination, rawText.slice(0, 20_000)),
          schema: PasteEnvelopeSchema,
          maxTokens: 6144,
          temperature: 0.25,
          timeoutMs: 55_000,
          repairAttempts: 1,
          lenient: lenientPasteEnvelope,
        });
        const ctx: NormaliseContext = {
          destination,
          country: archive?.country,
          countryCode: archive?.countryCode,
          source: "paste",
        };
        let attractions = (draft.attractions ?? []).map((item) =>
          normaliseAttraction(item, ctx),
        );
        let restaurants = (draft.restaurants ?? []).map((item) =>
          normaliseRestaurant(item, ctx),
        );
        if (!attractions.length && !restaurants.length) {
          const rules = ruleBasedExtraction(rawText, destination);
          attractions = rules.attractions;
          restaurants = rules.restaurants;
        }
        const calibrated = await safeCalibrate(
          [...attractions, ...restaurants],
          { maxLookups: 2 },
        );
        const fixed = calibrated.atoms;
        const atoms: DestinationAtom[] = dedupeAtoms([
          ...fixed.filter(
            (atom): atom is AttractionAtom => atom.kind === "attraction",
          ),
          ...fixed.filter(
            (atom): atom is RestaurantAtom => atom.kind === "restaurant",
          ),
        ]);
        if (!atoms.length) {
          throw new AtomRequestError(
            "文中没有识别出可用的景点或餐厅，请换一段包含具体名称的攻略",
            422,
          );
        }
        const finalAttractions = atoms.filter(
          (atom): atom is AttractionAtom => atom.kind === "attraction",
        );
        const finalRestaurants = atoms.filter(
          (atom): atom is RestaurantAtom => atom.kind === "restaurant",
        );
        return {
          source: "paste",
          cached: false,
          atoms,
          attractions: finalAttractions,
          restaurants: finalRestaurants,
          entities: atoms.map(atomToGeoEntity),
          research: researchPayload(research),
          notice: `🧩 已由 ${config.model} 从原文拆解出 ${finalAttractions.length} 个景点、${finalRestaurants.length} 个餐厅；已自动补全坐标与客观字段。`,
          elapsedMs: Date.now() - started,
          engine: engineMeta(config, calibrated.geocoded),
        };
      } catch (error) {
        if (error instanceof AtomRequestError) throw error;
        console.warn("[atoms] AI paste failed, using rule extraction", error);
        const rules = ruleBasedExtraction(rawText, destination);
        const atoms: DestinationAtom[] = [...rules.attractions, ...rules.restaurants];
        if (!atoms.length) {
          throw new AtomRequestError(
            `AI 拆解失败，且规则提取没有识别出地点：${
              error instanceof Error ? error.message : "未知错误"
            }`,
            422,
          );
        }
        return {
          source: "paste",
          cached: false,
          atoms,
          attractions: rules.attractions,
          restaurants: rules.restaurants,
          entities: atoms.map(atomToGeoEntity),
          notice: `规则提取兜底：识别出 ${rules.attractions.length} 个景点、${rules.restaurants.length} 个餐厅（AI 调用失败，已保留可编辑骨架）。`,
          elapsedMs: Date.now() - started,
          engine: engineMeta(config),
        };
      }
    }

    const rules = ruleBasedExtraction(rawText, destination);
    const atoms: DestinationAtom[] = [...rules.attractions, ...rules.restaurants];
    if (!atoms.length) {
      throw new AtomRequestError(
        "没有从文本中识别出景点或餐厅。请粘贴包含具体地点名（含「教堂 / 博物馆 / 餐厅 / 咖啡」等关键词）的段落。",
        422,
      );
    }
    const calibrated = await safeCalibrate(atoms, { maxLookups: 2 });
    const fixed = calibrated.atoms;
    return {
      source: "paste",
      cached: false,
      atoms: fixed,
      attractions: fixed.filter(
        (atom): atom is AttractionAtom => atom.kind === "attraction",
      ),
      restaurants: fixed.filter(
        (atom): atom is RestaurantAtom => atom.kind === "restaurant",
      ),
      entities: fixed.map(atomToGeoEntity),
      notice: `🧩 演示模式规则提取：识别出 ${rules.attractions.length} 个景点、${rules.restaurants.length} 个餐厅。配置 LLM_API_KEY 后可做语义级拆解与字段补全。`,
      elapsedMs: Date.now() - started,
      engine: engineMeta(config, calibrated.geocoded),
    };
  }

  /* ---------------------------- search mode -------------------------- */
  const cacheKey = attractionCacheKey(destination);
  if (!input.forceRefresh && granularity !== "landmark") {
    const hit = await readAtomsCache(cacheKey, "attraction");
    if (hit?.atoms.length) {
      const attractions = hit.atoms.filter(
        (atom): atom is AttractionAtom => atom.kind === "attraction",
      );
      const scoped =
        granularity === "country"
          ? attractions
          : filterAtomsByFocus(attractions, destination);
      const final = input.count ? scoped.slice(0, count) : scoped;
      if (final.length) {
        return {
          source: "cache",
          cached: true,
          atoms: final,
          attractions: final,
          restaurants: [],
          entities: final.map(atomToGeoEntity),
          notice: `${cachedNotice(hit.store, "attraction")} ${granularityNotice(
            destination,
            archive,
            granularity,
            Math.max(0, final.length - 1),
          )}`,
          elapsedMs: Date.now() - started,
          cacheStore: hit.store,
          engine,
        };
      }
    }
  }

  // A known landmark is deterministic and instant: lock the exact atom and
  // expand 3–5 nearby same-city companions even when a model key is present.
  if (granularity === "landmark" && archive && landmark) {
    const attractions = selectAttractions(
      archive,
      destination,
      granularity,
      landmark,
      input.count ? count : undefined,
    );
    return {
      source: "archive",
      cached: false,
      atoms: attractions,
      attractions,
      restaurants: [],
      entities: attractions.map(atomToGeoEntity),
      notice: `${archiveNotice(archive, "attraction")} ${granularityNotice(
        destination,
        archive,
        granularity,
        Math.max(0, attractions.length - 1),
      )}`,
      elapsedMs: Date.now() - started,
      engine,
    };
  }

  if (!config.apiKey) {
    if (archive) {
      const entry = selectAttractions(
        archive,
        destination,
        granularity,
        landmark,
        input.count ? count : undefined,
      );
      return {
        source: "archive",
        cached: false,
        atoms: entry,
        attractions: entry,
        restaurants: [],
        entities: entry.map(atomToGeoEntity),
        notice: `${archiveNotice(archive, "attraction")} ${granularityNotice(
          destination,
          archive,
          granularity,
          Math.max(0, entry.length - 1),
        )}`,
        elapsedMs: Date.now() - started,
        engine,
      };
    }
    const fallbackCenter = cityScopeFor(destination)?.center ?? {
      lat: 0,
      lng: 0,
    };
    const generic = genericAttractions(
      destination,
      count,
      fallbackCenter,
      input.country,
    );
    return {
      source: "archive",
      cached: false,
      atoms: generic,
      attractions: generic,
      restaurants: [],
      entities: generic.map(atomToGeoEntity),
      notice:
        "📦 该目的地暂未收录离线精品档案，已生成演示骨架。配置 LLM_API_KEY 后可实时抓取真实景点与攻略。",
      elapsedMs: Date.now() - started,
      engine,
    };
  }

  try {
    const targetCount = granularity === "landmark" ? 4 : count;
    const query = `${destination} ${
      input.theme ?? ""
    } 必去景点 门票 开放时间 最佳时段 动线 攻略`;
    const research = await searchWeb(query, 5);
    const draft = await chatJson({
      system: ATTRACTION_ATOM_SYSTEM,
      user: attractionAtomUserPrompt(
        destination,
        researchToContext(research),
        new Date().toISOString().slice(0, 10),
        targetCount,
        scopeInstruction(destination, granularity),
      ),
      schema: AttractionEnvelopeSchema,
      rootArrayKey: "attractions",
      maxTokens: 3000,
      temperature: 0.35,
      timeoutMs: 20_000,
      repairAttempts: 1,
      lenient: lenientAttractionEnvelope,
    });
    const focusCity =
      cityScopeFor(destination)?.city ?? parseCityArea(destination).city;
    const ctx: NormaliseContext = {
      destination,
      country: input.country ?? archive?.country,
      countryCode: archive?.countryCode,
      city: focusCity ?? archive?.destination,
      source: "ai",
    };
    const raw = draft.attractions ?? draft.atoms ?? [];
    const normalised = dedupeAtoms(
      raw.map((item) => normaliseAttraction(item, ctx)),
    ).slice(0, input.count ? count : targetCount);
    const focused =
      granularity === "country"
        ? normalised
        : filterAtomsByFocus(normalised, destination);
    if (!focused.length) {
      throw new AtomRequestError("模型没有返回可用的景点原子，请重试", 502);
    }
    // Latency budget: at most one external geocode lookup per search request.
    const calibrated = await safeCalibrate(focused, { maxLookups: 1 });
    const attractions = calibrated.atoms;
    await safeWriteCache(cacheKey, "attraction", attractions, {
      destination,
      city: archive?.destination,
    });
    return {
      source: "ai",
      cached: false,
      atoms: attractions,
      attractions,
      restaurants: [],
      entities: attractions.map(atomToGeoEntity),
      research: researchPayload(research),
      notice: `${
        config.tavilyKey
          ? `已联网检索 ${research.length} 条资料，并由 ${config.model} 拆解为 ${attractions.length} 个景点原子；门票、坐标请在出行前复核。`
          : `未配置 TAVILY_API_KEY，内容来自 ${config.model} 知识库；门票、坐标请在出行前复核。`
      } ${granularityNotice(
        destination,
        archive,
        granularity,
        Math.max(0, attractions.length - 1),
      )}`,
      elapsedMs: Date.now() - started,
      cacheStore: atomCacheStore(),
      engine: engineMeta(config, calibrated.geocoded),
    };
  } catch (error) {
    console.error("[atoms] attraction generation failed", error);
    if (archive) {
      const attractions = selectAttractions(
        archive,
        destination,
        granularity,
        landmark,
      );
      return {
        source: "archive",
        cached: false,
        atoms: attractions,
        attractions,
        restaurants: [],
        entities: attractions.map(atomToGeoEntity),
        notice: `AI 生成失败，已回退「${archive.destination}」离线精品档案：${
          error instanceof Error ? error.message : "未知错误"
        } ${granularityNotice(
          destination,
          archive,
          granularity,
          Math.max(0, attractions.length - 1),
        )}`,
        elapsedMs: Date.now() - started,
        engine,
      };
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Restaurants                                                         */
/* ------------------------------------------------------------------ */

type GenerateRestaurantsInput = {
  destination: string;
  cityOrArea?: string;
  forceRefresh?: boolean;
  count?: number;
};

export async function generateRestaurantAtoms(
  input: GenerateRestaurantsInput,
): Promise<RestaurantGenerationResult> {
  const started = Date.now();
  const destination = input.destination.trim();
  if (!destination) throw new AtomRequestError("请输入目的地", 400);
  const config = await resolveAiConfig();
  const engine = engineMeta(config);
  const archive = resolveArchiveContext(
    [destination, input.cityOrArea].filter(Boolean).join(" "),
  );
  const landmark = isArchiveAlias(destination)
    ? findArchiveAtomExact(destination)
    : findArchiveAtom(destination);
  const granularity = atomGranularity(destination, archive, landmark);
  // Latency budget: 3–4 restaurants only.
  const count = input.count && input.count > 0 ? Math.min(5, input.count) : 4;
  const cacheKey = restaurantCacheKey(destination, input.cityOrArea);

  if (!input.forceRefresh && granularity !== "landmark") {
    const hit = await readAtomsCache(cacheKey, "restaurant");
    if (hit?.atoms.length) {
      const restaurants = hit.atoms.filter(
        (atom): atom is RestaurantAtom => atom.kind === "restaurant",
      );
      const scoped =
        granularity === "country"
          ? restaurants
          : filterAtomsByFocus(restaurants, destination, input.cityOrArea);
      const final = input.count ? scoped.slice(0, count) : scoped;
      if (final.length) {
        return {
          source: "cache",
          cached: true,
          atoms: final,
          attractions: [],
          restaurants: final,
          entities: final.map(atomToGeoEntity),
          notice: `${cachedNotice(hit.store, "restaurant")} ${granularityNotice(
            destination,
            archive,
            granularity,
            Math.max(0, final.length - 1),
          )}`,
          elapsedMs: Date.now() - started,
          cacheStore: hit.store,
          engine,
        };
      }
    }
  }

  if (granularity === "landmark" && archive && landmark) {
    const restaurants = selectRestaurants(
      archive,
      destination,
      granularity,
      landmark,
      input.count ? count : undefined,
    );
    return {
      source: "archive",
      cached: false,
      atoms: restaurants,
      attractions: [],
      restaurants,
      entities: restaurants.map(atomToGeoEntity),
      notice: `${archiveNotice(archive, "restaurant")} ${granularityNotice(
        destination,
        archive,
        granularity,
        Math.max(0, restaurants.length - 1),
      )}`,
      elapsedMs: Date.now() - started,
      engine,
    };
  }

  if (!config.apiKey) {
    if (archive) {
      const restaurants = selectRestaurants(
        archive,
        destination,
        granularity,
        landmark,
        input.count ? count : undefined,
      );
      return {
        source: "archive",
        cached: false,
        atoms: restaurants,
        attractions: [],
        restaurants,
        entities: restaurants.map(atomToGeoEntity),
        notice: `${archiveNotice(archive, "restaurant")} ${granularityNotice(
          destination,
          archive,
          granularity,
          Math.max(0, restaurants.length - 1),
        )}`,
        elapsedMs: Date.now() - started,
        engine,
      };
    }
    const fallbackCenter = cityScopeFor(destination)?.center ?? {
      lat: 0,
      lng: 0,
    };
    const generic = genericRestaurants(
      destination,
      count,
      fallbackCenter,
      input.cityOrArea,
    );
    return {
      source: "archive",
      cached: false,
      atoms: generic,
      attractions: [],
      restaurants: generic,
      entities: generic.map(atomToGeoEntity),
      notice:
        "📦 该目的地暂未收录离线精品餐厅档案，已生成演示骨架。配置 LLM_API_KEY 后可实时聚合多平台评价。",
      elapsedMs: Date.now() - started,
      engine,
    };
  }

  try {
    const targetCount = granularity === "landmark" ? 4 : count;
    const research = await searchWeb(
      `${destination} ${input.cityOrArea ?? ""} 餐厅 推荐 评价 排队 人均 必比登`,
      5,
    );
    const draft = await chatJson({
      system: RESTAURANT_ATOM_SYSTEM,
      user: restaurantAtomUserPrompt(
        destination,
        input.cityOrArea ?? "",
        researchToContext(research),
        new Date().toISOString().slice(0, 10),
        targetCount,
        scopeInstruction(destination, granularity),
      ),
      schema: RestaurantEnvelopeSchema,
      rootArrayKey: "restaurants",
      maxTokens: 3000,
      temperature: 0.35,
      timeoutMs: 20_000,
      repairAttempts: 1,
      lenient: lenientRestaurantEnvelope,
    });
    const focusCity =
      cityScopeFor(destination)?.city ?? parseCityArea(destination).city;
    const ctx: NormaliseContext = {
      destination,
      country: archive?.country,
      countryCode: archive?.countryCode,
      city: focusCity ?? input.cityOrArea ?? archive?.destination,
      source: "ai",
    };
    const raw = draft.restaurants ?? draft.atoms ?? [];
    const normalised = filterAtomsByFocus(
      dedupeAtoms(raw.map((item) => normaliseRestaurant(item, ctx))),
      destination,
      input.cityOrArea,
    ).slice(0, input.count ? count : targetCount);
    if (!normalised.length) {
      throw new AtomRequestError("模型没有返回可用的餐厅原子，请重试", 502);
    }
    const calibrated = await safeCalibrate(normalised, { maxLookups: 1 });
    const restaurants = calibrated.atoms;
    await safeWriteCache(cacheKey, "restaurant", restaurants, {
      destination,
      city: input.cityOrArea,
    });
    return {
      source: "ai",
      cached: false,
      atoms: restaurants,
      attractions: [],
      restaurants,
      entities: restaurants.map(atomToGeoEntity),
      research: researchPayload(research),
      notice: `${
        config.tavilyKey
          ? `已联网检索 ${research.length} 条资料，并由 ${config.model} 聚合为 ${restaurants.length} 个餐厅原子与正负向标签。`
          : `未配置 TAVILY_API_KEY，内容来自 ${config.model} 知识库；评分与标签请在出行前复核。`
      } ${granularityNotice(
        destination,
        archive,
        granularity,
        Math.max(0, restaurants.length - 1),
      )}`,
      elapsedMs: Date.now() - started,
      cacheStore: atomCacheStore(),
      engine: engineMeta(config, calibrated.geocoded),
    };
  } catch (error) {
    console.error("[atoms] restaurant generation failed", error);
    if (archive) {
      const restaurants = selectRestaurants(
        archive,
        destination,
        granularity,
        landmark,
      );
      return {
        source: "archive",
        cached: false,
        atoms: restaurants,
        attractions: [],
        restaurants,
        entities: restaurants.map(atomToGeoEntity),
        notice: `AI 生成失败，已回退「${archive.destination}」离线精品餐厅档案：${
          error instanceof Error ? error.message : "未知错误"
        } ${granularityNotice(
          destination,
          archive,
          granularity,
          Math.max(0, restaurants.length - 1),
        )}`,
        elapsedMs: Date.now() - started,
        engine,
      };
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Complete single                                                     */
/* ------------------------------------------------------------------ */

function findArchiveAtomExact(name: string) {
  const needle = normaliseKey(name);
  if (!needle) return null;
  return (
    ARCHIVE_NAME_INDEX.find((entry) =>
      entry.names.some((candidate) => normaliseKey(candidate) === needle),
    )?.atom ?? null
  );
}

function isArchiveAlias(name: string) {
  const needle = normaliseKey(name);
  if (!needle) return false;
  return ATOM_ARCHIVE.some((entry) =>
    entry.aliases.some((alias) => normaliseKey(alias) === needle),
  );
}

function findArchiveAtom(name: string) {
  const needle = normaliseKey(name);
  if (!needle) return null;
  const exact = findArchiveAtomExact(name);
  if (exact) return exact;
  if (needle.length < 3) return null;
  const partial = ARCHIVE_NAME_INDEX.find((entry) =>
    entry.names.some((candidate) => {
      const value = normaliseKey(candidate);
      return value.includes(needle) || needle.includes(value);
    }),
  );
  return partial?.atom ?? null;
}

export async function completeAtom(input: CompleteAtomRequest) {
  const started = Date.now();
  const name = input.name.trim();
  const destination = input.destination.trim();
  if (!name) throw new AtomRequestError("请输入地点名称", 400);
  if (!destination) throw new AtomRequestError("请输入目的地", 400);
  const config = await resolveAiConfig();
  const archive = findArchiveEntry(destination);
  const cached = findArchiveAtom(name);

  if (!config.apiKey) {
    if (cached && cached.kind === input.itemType) {
      return {
        source: "archive" as const,
        atom: cloneAtom(cached, "archive"),
        entity: atomToGeoEntity(cached),
        notice: "📦 已从离线精品档案补全；配置 LLM_API_KEY 可补全任意地点。",
        elapsedMs: Date.now() - started,
      };
    }
    const center = archive?.center ?? { lat: 0, lng: 0 };
    const coords = jitter(center, `${destination}|${name}`, 7);
    const now = new Date().toISOString();
    if (input.itemType === "restaurant") {
      const atom = RestaurantAtomSchema.parse({
        id: atomId("restaurant", destination, name),
        kind: "restaurant",
        name,
        destination,
        city: archive?.destination ?? destination,
        country: archive?.country ?? destination,
        lat: coords.lat,
        lng: coords.lng,
        address: "演示坐标，请核验地址与营业时间",
        categoryLabel: "手动新增 · 待联网补全",
        summary: "手动新增的餐厅骨架，配置 LLM_API_KEY 后会补全评分与跨平台口碑。",
        googleRating: 4.2,
        overallScore: 78,
        priceLevel: "¥¥",
        sentimentTags: [
          { tag: "值得一试", countText: "100+", sentiment: "positive" },
          { tag: "信息待核验", countText: "50+", sentiment: "negative" },
          { tag: "需现场确认", countText: "30+", sentiment: "negative" },
        ],
        summaryEvaluation:
          "演示补全：没有实时联网评价，红绿标签仅用于验证交互；请出行前复核。",
        openingHours: "以现场公示为准",
        durationHours: 1.5,
        images: imageUrlsFor(
          visualThemeFor({ kind: "restaurant", country: archive?.country }),
          name,
          2,
        ),
        tags: ["手动新增", "待核验"],
        source: "manual",
        createdAt: now,
      });
      return {
        source: "archive" as const,
        atom,
        entity: atomToGeoEntity(atom),
        notice: "📦 演示补全：已填充可编辑骨架，配置 LLM_API_KEY 后可秒级补全真实字段。",
        elapsedMs: Date.now() - started,
      };
    }
    const atom = AttractionAtomSchema.parse({
      id: atomId("attraction", destination, name),
      kind: "attraction",
      name,
      destination,
      city: archive?.destination ?? destination,
      country: archive?.country ?? destination,
      lat: coords.lat,
      lng: coords.lng,
      address: "演示坐标，请核验地址与开放时间",
      categoryLabel: "手动新增 · 待联网补全",
      summary: "手动新增的景点骨架，配置 LLM_API_KEY 后会补全门票、历史与动线。",
      ticketInfo: "以现场公示为准",
      openingHours: "以现场公示为准",
      durationHours: 1.5,
      bestTimeToVisit: "上午开门后或傍晚闭馆前，避开正午团队",
      routeSuggestion: "与同城相邻点位按地图顺序串联，减少折返。",
      historicalBackground:
        "演示补全没有联网检索，因此不提供具体历史结论。配置 LLM_API_KEY 后会补全 160–320 字的深度历史与人文背景；当前字段请当作可编辑占位。",
      precautions: "请核验开放时间、门票与着装要求；热门时段提前预约。",
      highlights: ["手动新增", "待核验"],
      images: imageUrlsFor(
        visualThemeFor({ kind: "attraction", country: archive?.country }),
        name,
        2,
      ),
      tags: ["手动新增", "待核验"],
      source: "manual",
      createdAt: now,
    });
    return {
      source: "archive" as const,
      atom,
      entity: atomToGeoEntity(atom),
      notice: "📦 演示补全：已填充可编辑骨架，配置 LLM_API_KEY 后可秒级补全真实字段。",
      elapsedMs: Date.now() - started,
    };
  }

  try {
    const research = await searchWeb(
      `${name} ${destination} ${
        input.itemType === "restaurant" ? "餐厅 评价 排队" : "景点 门票 开放时间 历史"
      }`,
      4,
    );
    const system =
      input.itemType === "restaurant"
        ? COMPLETE_RESTAURANT_SYSTEM
        : COMPLETE_ATTRACTION_SYSTEM;
    const schema =
      input.itemType === "restaurant"
        ? CompleteRestaurantEnvelopeSchema
        : CompleteAttractionEnvelopeSchema;
    const draft = await chatJson({
      system,
      user: completeAtomUserPrompt(name, destination, input.itemType),
      schema,
      maxTokens: 4096,
      temperature: 0.25,
      timeoutMs: 45_000,
      repairAttempts: 1,
      lenient: lenientCompleteDraft,
    });
    const envelope = draft as { atom?: unknown };
    const rawPayload = (envelope.atom ?? draft) as unknown;
    const payloadRecord =
      rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload)
        ? (rawPayload as Record<string, unknown>)
        : {};
    // The user already supplied the name; never let a missing name field fail
    // the completion after the model has been paid for.
    const payload: Record<string, unknown> = {
      ...payloadRecord,
      name:
        typeof payloadRecord.name === "string" && payloadRecord.name.trim()
          ? payloadRecord.name
          : name,
    };
    const ctx: NormaliseContext = {
      destination,
      country: archive?.country,
      countryCode: archive?.countryCode,
      city: archive?.destination,
      source: "ai",
    };
    const atom =
      input.itemType === "restaurant"
        ? normaliseRestaurant(
            RestaurantDraftSchema.parse(payload),
            ctx,
          )
        : normaliseAttraction(
            AttractionDraftSchema.parse(payload),
            ctx,
          );
    const calibrated = await safeCalibrate([atom], { maxLookups: 1 });
    const finalAtom = calibrated.atoms[0] ?? atom;
    return {
      source: "ai" as const,
      atom: finalAtom,
      entity: atomToGeoEntity(finalAtom),
      research: researchPayload(research),
      notice: config.tavilyKey
        ? "已结合联网检索补全；关键信息请二次核验。"
        : "未配置 TAVILY_API_KEY，来自模型知识库；关键信息请二次核验。",
      elapsedMs: Date.now() - started,
    };
  } catch (error) {
    console.error("[atoms] complete-single failed", error);
    if (cached && cached.kind === input.itemType) {
      return {
        source: "archive" as const,
        atom: cloneAtom(cached, "archive"),
        entity: atomToGeoEntity(cached),
        notice: `AI 补全失败，已回退离线档案：${
          error instanceof Error ? error.message : "未知错误"
        }`,
        elapsedMs: Date.now() - started,
      };
    }
    throw error;
  }
}

