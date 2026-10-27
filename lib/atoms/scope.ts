import type { DestinationAtom } from "@/types/atom";
import {
  getProjectCountries,
  type ProjectCountriesSource,
} from "@/types/schema";
import { normaliseKey } from "@/lib/atoms/atom-utils";

/**
 * Destination scope + granularity helpers (Module 3 / Studio).
 *
 * The atom library is deliberately one global cache. The UI must therefore be
 * able to answer two questions cheaply:
 *
 *   1. Does this atom belong to the current trip's country scope?
 *   2. What did the user mean by「日本」/「京都」/「京都东山区」/「伏见稻荷大社」?
 *
 * Both answers live here (client + server safe) so the panel and the API agree
 * on canonical country/city names. No fetch, no global state.
 */

/* ------------------------------------------------------------------ */
/* Canonical country names                                             */
/* ------------------------------------------------------------------ */

/**
 * Aliases → canonical Chinese country name. Keep the archive countries first
 * (日本 / 柬埔寨 / 土耳其 / 肯尼亚), then the 10 briefing countries so a trip
 * created from `/briefing` still resolves even when its atom archive is empty.
 */
export const COUNTRY_ALIASES: Record<string, string> = {
  // Archive countries
  日本: "日本",
  japan: "日本",
  jp: "日本",
  日本国: "日本",
  柬埔寨: "柬埔寨",
  cambodia: "柬埔寨",
  kh: "柬埔寨",
  土耳其: "土耳其",
  turkey: "土耳其",
  türkiye: "土耳其",
  turkiye: "土耳其",
  tr: "土耳其",
  肯尼亚: "肯尼亚",
  kenya: "肯尼亚",
  ke: "肯尼亚",
  // Briefing countries / common neighbours
  老挝: "老挝",
  laos: "老挝",
  la: "老挝",
  秘鲁: "秘鲁",
  peru: "秘鲁",
  pe: "秘鲁",
  冰岛: "冰岛",
  iceland: "冰岛",
  is: "冰岛",
  法国: "法国",
  france: "法国",
  fr: "法国",
  意大利: "意大利",
  italy: "意大利",
  it: "意大利",
  摩洛哥: "摩洛哥",
  morocco: "摩洛哥",
  ma: "摩洛哥",
  泰国: "泰国",
  thailand: "泰国",
  th: "泰国",
  越南: "越南",
  vietnam: "越南",
  vn: "越南",
  中国: "中国",
  china: "中国",
  cn: "中国",
  西班牙: "西班牙",
  spain: "西班牙",
  es: "西班牙",
  葡萄牙: "葡萄牙",
  portugal: "葡萄牙",
  pt: "葡萄牙",
  希腊: "希腊",
  greece: "希腊",
  gr: "希腊",
  埃及: "埃及",
  egypt: "埃及",
  eg: "埃及",
  美国: "美国",
  usa: "美国",
  "united states": "美国",
  us: "美国",
};

const COUNTRY_ALIAS_ENTRIES = Object.entries(COUNTRY_ALIASES).sort(
  (a, b) => b[0].length - a[0].length,
);

/** Canonicalise 日本国 / Japan / JP / 日本 → 日本. Unknown values pass through. */
export function canonicalCountry(value: string | undefined | null): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  const key = trimmed.toLowerCase();
  const exact = COUNTRY_ALIASES[key];
  if (exact) return exact;
  const hit = COUNTRY_ALIAS_ENTRIES.find(([alias]) =>
    key.includes(alias.toLowerCase()),
  );
  return hit?.[1] ?? trimmed;
}

/** Find a country mentioned anywhere in a free-form destination string. */
export function countryFromText(text: string): string | undefined {
  const key = text.trim().toLowerCase();
  if (!key) return undefined;
  const hit = COUNTRY_ALIAS_ENTRIES.find(([alias]) =>
    key.includes(alias.toLowerCase()),
  );
  return hit?.[1];
}

/* ------------------------------------------------------------------ */
/* City / area table                                                   */
/* ------------------------------------------------------------------ */

export type CityScope = {
  country: string;
  city: string;
  aliases: string[];
  center: { lat: number; lng: number };
  /** Chinese area/district aliases → keywords used in atom names/addresses. */
  areas?: Record<string, string[]>;
};

export const CITY_TABLE: CityScope[] = [
  {
    country: "日本",
    city: "京都",
    aliases: ["京都", "kyoto"],
    center: { lat: 35.0116, lng: 135.7681 },
    areas: {
      东山区: ["higashiyama", "东山"],
      岚山: ["arashiyama", "岚山"],
      祇园: ["gion", "祇园"],
      伏见: ["fushimi", "伏见"],
      下京区: ["shimogyo", "下京"],
      中京区: ["nakagyo", "中京"],
      上京区: ["kamigyo", "上京"],
      左京区: ["sakyo", "左京"],
      右京区: ["ukyo", "右京"],
      北区: ["kita ward", "北区"],
      南区: ["minami ward", "南区"],
    },
  },
  {
    country: "日本",
    city: "东京",
    aliases: ["东京", "tokyo"],
    center: { lat: 35.6762, lng: 139.6503 },
    areas: {
      涩谷: ["shibuya", "涩谷"],
      新宿: ["shinjuku", "新宿"],
      浅草: ["asakusa", "浅草"],
      台东区: ["taito", "台东"],
      千代田: ["chiyoda", "千代田"],
      银座: ["ginza", "银座"],
    },
  },
  {
    country: "日本",
    city: "大阪",
    aliases: ["大阪", "osaka"],
    center: { lat: 34.6937, lng: 135.5023 },
    areas: {
      难波: ["namba", "难波"],
      心斋桥: ["shinsaibashi", "心斋桥"],
      梅田: ["umeda", "梅田"],
    },
  },
  {
    country: "日本",
    city: "奈良",
    aliases: ["奈良", "nara"],
    center: { lat: 34.6851, lng: 135.8048 },
    areas: { 奈良公园: ["nara park", "奈良公园"] },
  },
  {
    country: "柬埔寨",
    city: "暹粒",
    aliases: ["暹粒", "siem reap", "siemreap", "吴哥", "angkor"],
    center: { lat: 13.3614, lng: 103.8596 },
    areas: {
      吴哥窟: ["angkor wat", "吴哥窟"],
      老市场: ["old market", "老市场"],
      酒吧街: ["pub street", "酒吧街"],
    },
  },
  {
    country: "柬埔寨",
    city: "金边",
    aliases: ["金边", "phnom penh"],
    center: { lat: 11.5564, lng: 104.9282 },
  },
  {
    country: "土耳其",
    city: "伊斯坦布尔",
    aliases: ["伊斯坦布尔", "istanbul", "君士坦丁堡"],
    center: { lat: 41.0082, lng: 28.9784 },
    areas: {
      法提赫区: ["fatih", "法提赫"],
      苏丹艾哈迈德: ["sultan ahmet", "sultanahmet", "苏丹艾哈迈德"],
      贝伊奥卢: ["beyoglu", "beyoğlu", "贝伊奥卢"],
      卡达柯伊: ["kadikoy", "kadıköy", "卡达柯伊"],
      加拉塔: ["galata", "加拉塔"],
      大巴扎: ["grand bazaar", "大巴扎"],
    },
  },
  {
    country: "土耳其",
    city: "格雷梅",
    aliases: ["格雷梅", "goreme", "卡帕多奇亚", "cappadocia"],
    center: { lat: 38.6431, lng: 34.8289 },
    areas: {
      格雷梅: ["goreme", "格雷梅"],
      乌奇希萨尔: ["uchisar", "乌奇希萨尔"],
      帕夏贝: ["pasabag", "帕夏贝"],
    },
  },
  {
    country: "土耳其",
    city: "安卡拉",
    aliases: ["安卡拉", "ankara"],
    center: { lat: 39.9334, lng: 32.8597 },
  },
  {
    country: "肯尼亚",
    city: "马赛马拉",
    aliases: ["马赛马拉", "maasai mara", "masai mara", "mara"],
    center: { lat: -1.4927, lng: 35.1428 },
    areas: {
      马拉河: ["mara river", "马拉河"],
      马赛村: ["maasai village", "马赛村"],
    },
  },
  {
    country: "肯尼亚",
    city: "内罗毕",
    aliases: ["内罗毕", "nairobi"],
    center: { lat: -1.2921, lng: 36.8219 },
    areas: {
      长颈鹿中心: ["giraffe centre", "长颈鹿中心"],
      大象孤儿院: ["sheldrick", "大象孤儿院"],
    },
  },
  {
    country: "肯尼亚",
    city: "纳库鲁",
    aliases: ["纳库鲁", "nakuru"],
    center: { lat: -0.3031, lng: 36.08 },
  },
  {
    country: "肯尼亚",
    city: "奈瓦沙",
    aliases: ["奈瓦沙", "naivasha"],
    center: { lat: -0.7167, lng: 36.4333 },
  },
  {
    country: "老挝",
    city: "琅勃拉邦",
    aliases: ["琅勃拉邦", "luang prabang", "luangprabang"],
    center: { lat: 19.8833, lng: 102.1333 },
  },
  {
    country: "老挝",
    city: "万象",
    aliases: ["万象", "vientiane"],
    center: { lat: 17.9757, lng: 102.6331 },
  },
  {
    country: "秘鲁",
    city: "利马",
    aliases: ["利马", "lima"],
    center: { lat: -12.0464, lng: -77.0428 },
  },
  {
    country: "秘鲁",
    city: "库斯科",
    aliases: ["库斯科", "cusco", "cuzco"],
    center: { lat: -13.5319, lng: -71.9675 },
  },
  {
    country: "冰岛",
    city: "雷克雅未克",
    aliases: ["雷克雅未克", "reykjavik"],
    center: { lat: 64.1466, lng: -21.9426 },
  },
  {
    country: "法国",
    city: "巴黎",
    aliases: ["巴黎", "paris"],
    center: { lat: 48.8566, lng: 2.3522 },
  },
  {
    country: "意大利",
    city: "罗马",
    aliases: ["罗马", "rome", "roma"],
    center: { lat: 41.9028, lng: 12.4964 },
  },
  {
    country: "摩洛哥",
    city: "马拉喀什",
    aliases: ["马拉喀什", "marrakech"],
    center: { lat: 31.6295, lng: -7.9811 },
  },
];

const CITY_ENTRIES = CITY_TABLE.flatMap((entry) =>
  entry.aliases.map((alias) => ({ entry, alias: alias.toLowerCase() })),
).sort((a, b) => b.alias.length - a.alias.length);

const POI_SUFFIX =
  /(塔|寺|神社|大社|博物馆|美术馆|教堂|清真寺|宫殿|皇宫|城堡|公园|市场|市集|餐厅|饭店|餐馆|咖啡馆|咖啡|酒店|旅馆|车站|駅|桥|瀑布|遗址|石窟)$/;

const GENERIC_DESTINATION_NOISE =
  /(附近|周边|一带|地区|自由行|旅行|旅游|攻略|打卡|必去|推荐|safari|tour|trip)/gi;

export type ParsedCityArea = {
  country?: string;
  city?: string;
  area?: string;
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Resolve 京都 / 京都东山区 / 伊斯坦布尔法提赫区 to city + area. */
export function parseCityArea(text: string): ParsedCityArea {
  const value = text.trim();
  if (!value) return {};
  const key = value.toLowerCase();
  const hits = CITY_ENTRIES.filter((entry) => key.includes(entry.alias));
  const uniqueCities = Array.from(
    new Map(hits.map((hit) => [hit.entry.city, hit.entry])).values(),
  );

  if (uniqueCities.length > 1) {
    const countries = Array.from(
      new Set(uniqueCities.map((entry) => entry.country)),
    );
    return countries.length === 1 ? { country: countries[0] } : {};
  }

  const hit = uniqueCities[0];
  if (!hit) return {};

  const country = hit.country;
  const city = hit.city;
  let remainder = value;
  for (const alias of hit.aliases) {
    remainder = remainder.replace(
      new RegExp(escapeRegExp(alias), "gi"),
      " ",
    );
  }
  // Remove the country name as well, otherwise「日本 京都」leaves 日本 behind.
  for (const [alias, canonical] of COUNTRY_ALIAS_ENTRIES) {
    // Skip ISO-3166 two-letter aliases: removing "is"/"ma"/"us" from arbitrary
    // text would corrupt city names such as "Istanbul".
    if (canonical !== country || /^[a-z]{2}$/.test(alias)) continue;
    remainder = remainder.replace(
      new RegExp(escapeRegExp(alias), "gi"),
      " ",
    );
  }
  remainder = remainder
    .replace(GENERIC_DESTINATION_NOISE, " ")
    .replace(/[·・,，、/+|｜()（）【】[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const knownArea = Object.keys(hit.areas ?? {}).find(
    (area) => value.includes(area) || key.includes(area.toLowerCase()),
  );
  if (knownArea) return { country, city, area: knownArea };

  const plain = remainder.replace(/[区县町市]$/g, "");
  if (!plain || plain.length < 2 || plain.length > 12 || POI_SUFFIX.test(remainder)) {
    return { country, city };
  }
  // Without a district suffix, only accept a short standalone area token (e.g.
  //「北部」). Generic sentence leftovers must not become a fake district.
  if (!/[区县町市]$/.test(remainder) && plain.length > 6) {
    return { country, city };
  }
  return { country, city, area: plain };
}

export function cityScopeFor(value: string): CityScope | undefined {
  const parsed = parseCityArea(value);
  if (!parsed.city) return undefined;
  return CITY_TABLE.find((entry) => entry.city === parsed.city);
}

export function areaKeywords(area: string) {
  const plain = normaliseKey(area).replace(/[区县町市]$/g, "");
  const table = CITY_TABLE.flatMap((entry) =>
    Object.entries(entry.areas ?? {}),
  ).find(([key]) => normaliseKey(key) === normaliseKey(area));
  const keywords = table?.[1] ?? [];
  return Array.from(
    new Set(
      [area, plain, ...keywords]
        .map((value) => value.trim())
        .filter((value) => value.length >= 1),
    ),
  );
}

/** Does an atom sit in the requested administrative area? */
export function atomMatchesArea(
  atom: DestinationAtom,
  area: string,
  city?: string,
) {
  if (!area.trim()) return false;
  if (city && normaliseKey(atom.city) !== normaliseKey(city)) return false;
  const keywords = areaKeywords(area).map(normaliseKey);
  const fields = [
    atom.name,
    atom.nameEn ?? "",
    atom.address ?? "",
    atom.city,
    atom.categoryLabel,
    atom.tags.join(" "),
  ].map(normaliseKey);
  return keywords.some((keyword) =>
    fields.some((field) => field.includes(keyword)),
  );
}

/* ------------------------------------------------------------------ */
/* Project scope                                                      */
/* ------------------------------------------------------------------ */

export type ProjectScope = {
  countries: string[];
  focusCity?: string;
  focusArea?: string;
  destination: string;
  isMulti: boolean;
};

function uniqueStrings(values: readonly string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

/**
 * Resolve a trip to its country scope. Uses the shared `getProjectCountries`
 * so a destination like「柬埔寨·老挝」works even without an explicit array.
 */
export function resolveProjectScope(
  project: ProjectCountriesSource,
): ProjectScope {
  const raw = getProjectCountries(project);
  const countries = uniqueStrings(raw.map((value) => canonicalCountry(value)));
  const destination =
    typeof project.destination === "string" ? project.destination.trim() : "";
  const parsed = parseCityArea(`${destination} ${project.country ?? ""}`);
  if (!countries.length && parsed.country) countries.push(parsed.country);
  return {
    countries,
    focusCity: parsed.city,
    focusArea: parsed.area,
    destination: destination || countries[0] || "",
    isMulti: countries.length > 1,
  };
}

export function atomMatchesProjectScope(
  atom: DestinationAtom,
  project: ProjectCountriesSource,
) {
  const scope = resolveProjectScope(project);
  if (!scope.countries.length) return true;
  const country = canonicalCountry(atom.country);
  if (scope.countries.includes(country)) return true;
  // Some imported atoms only carry a city; accept a focus-city match.
  if (scope.focusCity && normaliseKey(atom.city) === normaliseKey(scope.focusCity)) {
    return true;
  }
  return false;
}

export function scopeCountryCounts(atoms: DestinationAtom[]) {
  const counts = new Map<string, number>();
  for (const atom of atoms) {
    const country = canonicalCountry(atom.country) || "未知";
    counts.set(country, (counts.get(country) ?? 0) + 1);
  }
  return counts;
}

export type AtomScope = {
  destination?: string;
  countries?: string[];
};

/**
 * Align freshly fetched atoms to the active trip's scope. Only atom's country
 * must belong to the trip; cross-scope landmarks keep their own destination so
 * the UI can label them as an intentional cross-scope result.
 */
export function alignAtomsToScope<T extends DestinationAtom>(
  atoms: T[],
  scope?: AtomScope | null,
): T[] {
  if (!scope?.destination?.trim() || !scope.countries?.length) return atoms;
  const countries = uniqueStrings(scope.countries.map(canonicalCountry));
  if (!countries.length) return atoms;
  return atoms.map((atom) =>
    countries.includes(canonicalCountry(atom.country))
      ? { ...atom, destination: scope.destination!.trim() }
      : atom,
  );
}

/* ------------------------------------------------------------------ */
/* Backward-compatible token helpers (used by older module code)       */
/* ------------------------------------------------------------------ */

export function tripScopeTokens(destination: string, country?: string) {
  const scope = resolveProjectScope({ destination, country });
  return uniqueStrings([
    ...scope.countries,
    scope.focusCity ?? "",
    scope.focusArea ?? "",
  ]).map(normaliseKey);
}

export function atomMatchesScope(
  atom: DestinationAtom,
  destination: string,
  country?: string,
) {
  return atomMatchesProjectScope(atom, { destination, country });
}

export function atomsMatchTripScope(
  atoms: DestinationAtom[],
  destination: string,
  country?: string,
) {
  return atoms.some((atom) => atomMatchesScope(atom, destination, country));
}
