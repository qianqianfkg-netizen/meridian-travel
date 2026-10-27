import {
  type AttractionAtom,
  type DestinationAtom,
  type RestaurantAtom,
  type SentimentTag,
} from "@/types/atom";
import type { GeoEntity } from "@/types/schema";

/* ------------------------------------------------------------------ */
/* Determinism                                                         */
/* ------------------------------------------------------------------ */

export function hashString(input: string) {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

export function slugify(input: string) {
  return input
    .trim()
    .toLowerCase()
    .replace(/['’"“”]/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function atomId(
  kind: "attraction" | "restaurant",
  destination: string,
  name: string,
) {
  const digest = hashString(`${destination}|${kind}|${name}`).toString(36);
  const slug = slugify(name).slice(0, 18) || kind;
  return `atom-${kind}-${slug}-${digest}`;
}

export function normaliseKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s·・,，.。'’"“”\-_/\\()（）+&]/g, "");
}

export function atomKey(atom: Pick<DestinationAtom, "kind" | "name" | "city">) {
  return `${atom.kind}|${normaliseKey(atom.name)}|${normaliseKey(atom.city)}`;
}

/** Dedupe in insertion order; the first occurrence wins. */
export function dedupeAtoms<T extends DestinationAtom>(atoms: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const atom of atoms) {
    const key = atomKey(atom);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(atom);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Imagery                                                             */
/* ------------------------------------------------------------------ */

/**
 * Deterministic, real CDN URLs used when a source does not provide imagery.
 * The UI always renders an in-house SVG art cover on top of `onError`, so a
 * blocked or dead CDN can never produce a broken-image icon.
 */
const UNSPLASH_POOL = {
  city: [
    "https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=900&q=70",
  ],
  sacred: [
    "https://images.unsplash.com/photo-1541432901042-2d8bd64b4a9b?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1519817650390-64a93db51149?auto=format&fit=crop&w=900&q=70",
  ],
  temple: [
    "https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=900&q=70",
  ],
  safari: [
    "https://images.unsplash.com/photo-1516426122078-c23e76319801?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1547471080-7cc2caa01a7e?auto=format&fit=crop&w=900&q=70",
  ],
  kyoto: [
    "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1492571350019-22de08371fd3?auto=format&fit=crop&w=900&q=70",
  ],
  food: [
    "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=70",
  ],
  coffee: [
    "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=70",
  ],
  market: [
    "https://images.unsplash.com/photo-1533900298318-6b8da08a523e?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=900&q=70",
  ],
  nature: [
    "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=900&q=70",
    "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=900&q=70",
  ],
} as const;

export type AtomVisualTheme =
  | "city"
  | "sacred"
  | "temple"
  | "safari"
  | "kyoto"
  | "food"
  | "coffee"
  | "market"
  | "nature";

export function visualThemeFor(atom: {
  kind: string;
  country?: string;
  city?: string;
  tags?: string[];
}): AtomVisualTheme {
  const haystack = `${atom.country ?? ""} ${atom.city ?? ""} ${
    atom.tags?.join(" ") ?? ""
  }`.toLowerCase();
  if (/日本|japan|京都|kyoto|东京|tokyo/.test(haystack)) return "kyoto";
  if (/柬埔寨|cambodia|吴哥|angkor|暹粒|siem/.test(haystack)) return "temple";
  if (/肯尼亚|kenya|马赛|mara|safari|草原|savanna/.test(haystack)) {
    return atom.kind === "restaurant" ? "food" : "safari";
  }
  if (/土耳其|turkey|istanbul|伊斯坦布尔|清真寺|mosque|教堂/.test(haystack)) {
    return atom.kind === "restaurant" ? "food" : "sacred";
  }
  if (atom.kind === "restaurant") {
    return /咖啡|cafe|coffee|甜品|dessert/.test(haystack) ? "coffee" : "food";
  }
  if (/市场|market|市集|巴扎/.test(haystack)) return "market";
  if (/自然|草原|湖|山|瀑布|峡谷|海滩|岛|nature|lake|beach/.test(haystack)) {
    return "nature";
  }
  return "city";
}

export function imageUrlsFor(
  theme: AtomVisualTheme,
  seed: string,
  count = 2,
): string[] {
  const pool = UNSPLASH_POOL[theme] ?? UNSPLASH_POOL.city;
  const start = hashString(seed) % pool.length;
  const images: string[] = [];
  for (let index = 0; index < Math.min(count, pool.length); index += 1) {
    images.push(pool[(start + index) % pool.length]!);
  }
  return images;
}

export function wikimediaImage(file: string, width = 900) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=${width}`;
}

/* ------------------------------------------------------------------ */
/* Projection to the v0 GeoEntity contract                             */
/* ------------------------------------------------------------------ */

function countFromText(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  const parsed = Number(digits || "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function categoryForAttraction(atom: AttractionAtom): GeoEntity["category"] {
  const haystack = `${atom.categoryLabel} ${atom.tags.join(" ")}`;
  if (/自然|草原|湖|山|瀑布|峡谷|海滩|国家公园|nature/.test(haystack)) {
    return "nature";
  }
  if (/市场|市集|购物|巴扎|market|bazaar/.test(haystack)) return "shopping";
  return "attraction";
}

/**
 * Atoms are the new source of truth; the rest of the studio still speaks
 * `GeoEntity`. This adapter is the only place the two worlds meet.
 */
export function atomToGeoEntity(atom: DestinationAtom): GeoEntity {
  if (atom.kind === "attraction") {
    return {
      id: atom.id,
      name: atom.name,
      nameEn: atom.nameEn,
      city: atom.city,
      country: atom.country,
      countryCode: atom.countryCode,
      category: categoryForAttraction(atom),
      coordinates: { lat: atom.lat, lng: atom.lng },
      address: atom.address,
      description: atom.summary,
      image: atom.images[0],
      durationMin: Math.max(15, Math.round(atom.durationHours * 60)),
      rating: atom.rating,
      tags: atom.tags,
      bestTime: atom.bestTimeToVisit,
      routeTip: atom.routeSuggestion,
      source:
        atom.source === "ai"
          ? "ai"
          : atom.source === "manual"
            ? "manual"
            : atom.source === "paste"
              ? "import"
              : "curated",
    };
  }

  const positive = atom.sentimentTags.filter(
    (tag) => tag.sentiment === "positive",
  );
  const negative = atom.sentimentTags.filter(
    (tag) => tag.sentiment === "negative",
  );

  return {
    id: atom.id,
    name: atom.name,
    nameEn: atom.nameEn,
    city: atom.city,
    country: atom.country,
    countryCode: atom.countryCode,
    category: /咖啡|cafe|coffee/.test(
      `${atom.categoryLabel} ${atom.tags.join(" ")}`,
    )
      ? "cafe"
      : "restaurant",
    coordinates: { lat: atom.lat, lng: atom.lng },
    address: atom.address,
    description: atom.summaryEvaluation,
    image: atom.images[0],
    durationMin: Math.max(30, Math.round(atom.durationHours * 60)),
    rating: atom.googleRating,
    priceLevel: atom.priceLevel,
    signatureDish: atom.signatureDish,
    tags: atom.tags,
    positiveTags: positive.map((tag) => tag.tag),
    negativeTags: negative.map((tag) => tag.tag),
    neutralTags: [],
    positiveCount: positive.reduce(
      (total, tag) => total + countFromText(tag.countText),
      0,
    ),
    negativeCount: negative.reduce(
      (total, tag) => total + countFromText(tag.countText),
      0,
    ),
    neutralCount: 0,
    bestTime: atom.openingHours,
    routeTip: atom.summaryEvaluation,
    source:
      atom.source === "ai"
        ? "ai"
        : atom.source === "manual"
          ? "manual"
          : atom.source === "paste"
            ? "import"
            : "curated",
  };
}

/* ------------------------------------------------------------------ */
/* Small presentation helpers (shared by cards and the drawer)         */
/* ------------------------------------------------------------------ */

export function formatHours(hours: number) {
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

export function sentimentSummary(atom: RestaurantAtom) {
  const positive = atom.sentimentTags.filter(
    (tag) => tag.sentiment === "positive",
  ).length;
  const negative = atom.sentimentTags.length - positive;
  return { positive, negative };
}

export function splitSentiments(tags: SentimentTag[]) {
  return {
    positive: tags.filter((tag) => tag.sentiment === "positive"),
    negative: tags.filter((tag) => tag.sentiment === "negative"),
  };
}

export function shortBestTime(value: string, max = 28) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function shortSummary(value: string, max = 64) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}
