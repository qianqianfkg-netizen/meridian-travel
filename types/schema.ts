import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Geometry & map                                                      */
/* ------------------------------------------------------------------ */

export const CoordinatesSchema = z.object({
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});

export const GeoCategorySchema = z.enum([
  "attraction",
  "restaurant",
  "cafe",
  "hotel",
  "nature",
  "shopping",
  "transit",
  "wishlist",
]);

/**
 * The single shape every map layer accepts. Anything that arrives on a
 * MapLibre source is normalised into this interface first.
 */
export const GeoEntitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameEn: z.string().optional(),
  city: z.string().min(1),
  country: z.string().min(1),
  countryCode: z.string().length(2).optional(),
  category: GeoCategorySchema,
  coordinates: CoordinatesSchema,
  address: z.string().optional(),
  description: z.string().optional(),
  image: z.string().optional(),
  durationMin: z.number().int().nonnegative().optional(),
  rating: z.number().min(0).max(5).optional(),
  tags: z.array(z.string()).default([]),
  /** AI enrichment — optional so the v0 seed and saved trips stay valid. */
  bestTime: z.string().optional(),
  routeTip: z.string().optional(),
  priceLevel: z.string().optional(),
  signatureDish: z.string().optional(),
  positiveTags: z.array(z.string()).optional(),
  negativeTags: z.array(z.string()).optional(),
  neutralTags: z.array(z.string()).optional(),
  positiveCount: z.number().int().nonnegative().optional(),
  negativeCount: z.number().int().nonnegative().optional(),
  neutralCount: z.number().int().nonnegative().optional(),
  source: z.enum(["curated", "manual", "ai", "import"]).default("curated"),
});

export type Coordinates = z.infer<typeof CoordinatesSchema>;
export type GeoCategory = z.infer<typeof GeoCategorySchema>;
export type GeoEntity = z.infer<typeof GeoEntitySchema>;

/* ------------------------------------------------------------------ */
/* Tickets & itinerary                                                 */
/* ------------------------------------------------------------------ */

export const TransportTicketSchema = z.object({
  id: z.string(),
  mode: z.enum(["flight", "train", "bus", "ferry", "drive"]),
  carrier: z.string().optional(),
  code: z.string().optional(),
  fromName: z.string().min(1),
  toName: z.string().min(1),
  departAt: z.string().optional(),
  arriveAt: z.string().optional(),
  seat: z.string().optional(),
  passenger: z.string().optional(),
  confirmation: z.string().optional(),
  rawText: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export type TransportTicket = z.infer<typeof TransportTicketSchema>;

/**
 * Canonical Vision/LLM ticket contract. The UI maps this shape into the richer
 * TransportTicket used by the timeline, preserving the v0 data contract.
 */
export const TransportItemSchema = z.object({
  type: z.enum(["flight", "train", "bus", "ferry", "car"]),
  code: z.string().trim().default(""),
  departurePlace: z.string().trim().min(1),
  arrivalPlace: z.string().trim().min(1),
  departureTime: z.string().trim().default(""),
  arrivalTime: z.string().trim().default(""),
  notes: z.string().trim().default(""),
  confidence: z.number().min(0).max(1).optional(),
});

export type TransportItem = z.infer<typeof TransportItemSchema>;

export const HotelStaySchema = z.object({
  checkInDay: z.number().int().min(0),
  checkOutDay: z.number().int().min(0),
  /** Resolved full address from the built-in library or Nominatim. */
  address: z.string().optional(),
  confirmation: z.string().optional(),
  room: z.string().optional(),
  breakfast: z.boolean().optional(),
  /** Where the address came from, so the UI can label it honestly. */
  source: z.enum(["library", "nominatim", "manual"]).optional(),
});

export type HotelStay = z.infer<typeof HotelStaySchema>;

export const ItineraryItemKindSchema = z.enum([
  "activity",
  "meal",
  "hotel",
  "transport",
  "note",
]);

export const ItineraryItemSchema = z.object({
  id: z.string(),
  dayIndex: z.number().int().min(0),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  kind: ItineraryItemKindSchema,
  title: z.string().min(1),
  subtitle: z.string().optional(),
  entityId: z.string().optional(),
  geo: CoordinatesSchema.optional(),
  image: z.string().optional(),
  note: z.string().optional(),
  durationMin: z.number().int().nonnegative().optional(),
  hotelStay: HotelStaySchema.optional(),
  ticket: TransportTicketSchema.optional(),
  sortOrder: z.number().int().min(0),
  /**
   * Module 4 — cached driving leg to the next stop on the same day.
   * Recomputed whenever the order, a cross-day move or a hotel changes.
   */
  driveMinutesToNext: z.number().nonnegative().optional(),
  driveDistanceKmToNext: z.number().nonnegative().optional(),
  driveSourceToNext: z.enum(["osrm", "haversine"]).optional(),
  /** Leg from the previous sequence stop (hotel or preceding node). */
  driveMinutesFromPrev: z.number().nonnegative().optional(),
  driveDistanceKmFromPrev: z.number().nonnegative().optional(),
  driveSourceFromPrev: z.enum(["osrm", "haversine"]).optional(),
});

export type ItineraryItemKind = z.infer<typeof ItineraryItemKindSchema>;
export type ItineraryItem = z.infer<typeof ItineraryItemSchema>;

export const DayPlanSchema = z.object({
  index: z.number().int().min(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().optional(),
  note: z.string().optional(),
});

export type DayPlan = z.infer<typeof DayPlanSchema>;

export const CoverPreferenceSchema = z.object({
  mode: z.enum(["first", "gallery", "wallpaper", "upload"]),
  image: z.string().optional(),
  /** Human readable source label, e.g. 「首日首景」「京都 · 秋日壁纸」. */
  label: z.string().optional(),
  /** Optional credit for curated destination wallpapers. */
  credit: z.string().optional(),
});

export type CoverPreference = z.infer<typeof CoverPreferenceSchema>;

export const TripStatusSchema = z.enum([
  "draft",
  "planning",
  "upcoming",
  "active",
  "completed",
  "memory",
]);

/** 多国联游作用域：一个国家数组，至少 1 项；单国行程可省略。 */
export const ProjectCountriesSchema = z
  .array(z.string().trim().min(1))
  .min(1);

export const TripSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  destination: z.string().min(1),
  country: z.string().min(1),
  /**
   * 多国联游作用域，例如 ["日本"] / ["柬埔寨", "老挝"]。
   * 可选：旧行程没有该字段，读取时用 `getProjectCountries()` 兼容推导。
   */
  countries: ProjectCountriesSchema.optional(),
  countryCode: z.string().length(2).optional(),
  timeZone: z.string().min(1),
  currency: z.string().length(3),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: TripStatusSchema.default("draft"),
  cover: CoverPreferenceSchema.default({ mode: "first" }),
  days: z.array(DayPlanSchema).min(1),
  entities: z.array(GeoEntitySchema),
  items: z.array(ItineraryItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Trip = z.infer<typeof TripSchema>;

/**
 * 兼容别名：较新的「行程项目」模块以 `TripProject` 命名同一份契约。
 * 保持两个名字指向同一个 schema，避免旧 `.data/trips.json` 与 API 分叉。
 */
export const TripProjectSchema = TripSchema;
export type TripProject = Trip;

/** 多国联游国家推导接受的最小结构，方便旧 Trip 与局部对象直接调用。 */
export type ProjectCountriesSource = {
  countries?: readonly string[] | null;
  destination?: string | null;
  country?: string | null;
};

const COUNTRY_SPLIT_PATTERN = /\s*(?:·|\/|、|，|,|\||\+|&|—|–)\s*/;

function uniqueCountries(values: readonly string[] | null | undefined): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

/**
 * 纯函数：取得一份行程所属的国家数组。
 *
 * 优先级：
 * 1. 显式 `countries`（多国联游的新数据）；
 * 2. `destination` 中含 `·` / `/` / `、` 等分隔符时，按多国拆分；
 * 3. 单段 destination 优先回退到 `country`（旧数据 destination 常是城市，
 *    例如 destination="京都"、country="日本"）；
 * 4. 最后才使用单段 destination 本身。
 *
 * 不读取也不修改全局状态，可在服务端、Store 与 UI 中复用。
 */
export function getProjectCountries(
  project: ProjectCountriesSource,
): string[] {
  const explicit = uniqueCountries(project.countries);
  if (explicit.length > 0) return explicit;

  const destination =
    typeof project.destination === "string" ? project.destination.trim() : "";
  const fromDestination = uniqueCountries(
    destination ? destination.split(COUNTRY_SPLIT_PATTERN) : [],
  );
  if (fromDestination.length > 1) return fromDestination;

  const country =
    typeof project.country === "string" ? project.country.trim() : "";
  if (country) return [country];

  return fromDestination;
}

export const TripUpsertSchema = z.object({
  trip: TripSchema,
});

export const RouteRequestSchema = z.object({
  points: z.array(CoordinatesSchema).min(2).max(25),
});

export const RouteLegSchema = z.object({
  /** Index of the origin point in the submitted sequence. */
  fromIndex: z.number().int().nonnegative(),
  toIndex: z.number().int().positive(),
  distanceKm: z.number().nonnegative(),
  durationMin: z.number().nonnegative(),
  source: z.enum(["osrm", "haversine"]),
});

export type RouteLeg = z.infer<typeof RouteLegSchema>;

export const RouteResultSchema = z.object({
  distanceKm: z.number().nonnegative(),
  durationMin: z.number().nonnegative(),
  geometry: z.object({
    type: z.literal("LineString"),
    coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
  }),
  /** Per-pair driving legs, used to write `driveMinutesToNext` back. */
  legs: z.array(RouteLegSchema).optional(),
  source: z.enum(["osrm", "haversine"]),
  notice: z.string().optional(),
});

export type RouteResult = z.infer<typeof RouteResultSchema>;

/* ------------------------------------------------------------------ */
/* World briefing                                                      */
/* ------------------------------------------------------------------ */

export const BriefingSectionSchema = z.object({
  kicker: z.string(),
  heading: z.string(),
  paragraphs: z.array(z.string()).min(1),
  pullQuote: z.string().optional(),
});

export const CountryProfileSchema = z.object({
  code: z.string().length(2),
  name: z.string(),
  nameEn: z.string(),
  capital: z.string(),
  timeZone: z.string(),
  currency: z.string().length(3),
  currencyName: z.string(),
  languages: z.array(z.string()),
  flightFromShanghai: z.string(),
  visa: z.string(),
  bestSeason: z.string(),
  accent: z.string(),
  image: z.string(),
  summary: z.string(),
  issue: z.string(),
  stats: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      note: z.string().optional(),
    }),
  ),
  sections: z.array(BriefingSectionSchema).min(1),
});

export type CountryProfile = z.infer<typeof CountryProfileSchema>;
export type BriefingSection = z.infer<typeof BriefingSectionSchema>;

/* ------------------------------------------------------------------ */
/* Module 2 — Country briefing contract                                */
/* ------------------------------------------------------------------ */

const NonEmptyText = z.string().trim().min(1);

/**
 * Runtime-validated IANA timezone. `Intl` is the only reliable source of
 * truth available in both Node and the browser.
 */
export const IanaTimeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
        return true;
      } catch {
        return false;
      }
    },
    { message: "必须是合法的 IANA 时区，例如 Europe/Istanbul" },
  );

export const PracticalInfoSchema = z.object({
  /** 签证政策：免签 / 落地签 / 电子签 / 需面签，以及可停留天数。 */
  visaPolicy: NonEmptyText,
  /** 插座与电压，例如“欧标 C/F 型，230V，50Hz”。 */
  powerPlug: NonEmptyText,
  /** 小费习惯与常见比例。 */
  tippingHabit: NonEmptyText,
  /** 报警 / 急救等紧急号码。 */
  emergencyNumber: NonEmptyText,
});

export const SignatureFoodSchema = z.object({
  name: NonEmptyText,
  description: NonEmptyText,
});

/**
 * 深度长文（小王 Albert 风格）。
 *
 * 可选的第一章「地理环境与天然禀赋」讲清楚国家所处的板块、疆域、
 * 人口、地形与邻国；三段核心长文回答“现在 / 为什么 / 未来”。
 * 旧档案没有地理章节时仍可正常解析。
 */
export const DeepDiveSchema = z.object({
  /**
   * 地理环境与天然禀赋：所处板块地区、国土面积、人口规模、
   * 国内地形分布、东南西北邻国与山海资源。
   */
  geographyAndEndowment: z.string().trim().optional(),
  /** 现在是什么样的：政治体制、经济支柱、社会现状与贫富结构。 */
  currentStatus: NonEmptyText,
  /** 为什么变成这样：关键历史转折、地缘博弈与制度演变。 */
  historicalEvolution: NonEmptyText,
  /** 未来会怎样：产业机遇、人口结构与地缘挑战。 */
  futureOutlook: NonEmptyText,
});

/** 地理示意数据：经纬范围、首都、四邻与地形要素。 */
export const GeographyFeatureSchema = z.object({
  label: z.string().trim().min(1).max(40),
  kind: z.enum([
    "mountain",
    "river",
    "desert",
    "sea",
    "plain",
    "plateau",
    "forest",
    "lake",
  ]),
  note: z.string().trim().max(80).optional(),
  /** 在疆域示意图中的相对位置（0–100）。 */
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
});

export const GeoPointSchema = z.object({
  name: NonEmptyText.max(60),
  /** 海拔（米），最低点可为负数。 */
  elevationM: z.number().finite().min(-500).max(9000).optional(),
});

export const GeographyProfileSchema = z.object({
  /** 所属大陆板块 / 地缘区位，如「南美洲西部 · 安第斯中央」。 */
  region: z.string().trim().max(80).optional(),
  /** 一句话地形骨架定性。 */
  terrainSummary: z.string().trim().max(100).optional(),
  highestPoint: GeoPointSchema.optional(),
  lowestPoint: GeoPointSchema.optional(),
  coreRivers: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
  coreRanges: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
  climateZones: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
  bounds: z.object({
    north: z.number().min(-90).max(90),
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    east: z.number().min(-180).max(180),
  }),
  capital: z.object({
    name: z.string().trim().min(1),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  neighbors: z.object({
    north: z.string().trim().min(1),
    south: z.string().trim().min(1),
    east: z.string().trim().min(1),
    west: z.string().trim().min(1),
  }),
  areaKm2: z.number().positive().optional(),
  areaComparison: z.string().trim().optional(),
  population: z.string().trim().optional(),
  features: z.array(GeographyFeatureSchema).max(8).optional(),
});

/** 国家最著名的核心景点之一：名称、城市、一句精华介绍与代表图。 */
export const IconicHighlightSchema = z.object({
  name: NonEmptyText,
  /** English name used for real Wikimedia image resolution. */
  nameEn: z.string().trim().optional(),
  city: z.string().trim().optional(),
  oneLiner: NonEmptyText,
  /** 代表图 URL / Base64 / 离线 SVG 兜底。 */
  imageUrl: z.string().trim().optional(),
  /** 可选坐标，用于「带着它去造物台」种子。 */
  coordinates: CoordinatesSchema.optional(),
});

export type IconicHighlight = z.infer<typeof IconicHighlightSchema>;

export const HeroStatSchema = z.object({
  label: z.string().trim().min(1).max(24),
  value: z.string().trim().min(1).max(48),
  detail: z.string().trim().max(80),
});

/**
 * 模块二的国家风物志核心契约。
 * 核心字段由 AI / 内置档案共同提供；其余为本地展示增强字段（可选），
 * 因此同一份 Schema 既能校验 LLM 输出，也能直接存进本地缓存。
 */
export const CountryBriefingSchema = z.object({
  id: z.string().min(1),
  /** 中文国家名，例如“土耳其”。 */
  countryName: NonEmptyText.max(80),
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase()),
  /** IANA 时区，例如 `Europe/Istanbul`。 */
  timezone: IanaTimeZoneSchema,
  /** ISO 4217 货币代码，例如 `TRY`。 */
  currencyCode: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase()),
  /** 1 单位当地货币可兑换的人民币金额。 */
  exchangeRateToCNY: z.number().finite().positive().max(100_000),
  practicalInfo: PracticalInfoSchema,
  /** 当地风俗习惯与核心禁忌。 */
  customsAndTaboos: z.array(NonEmptyText).min(1).max(12),
  /** 传统特色美食。 */
  signatureFoods: z.array(SignatureFoodSchema).min(1).max(12),
  deepDive: DeepDiveSchema,
  updatedAt: z.string().datetime({ offset: true }),
  /* ---- Optional editorial metadata (never required from the model) ---- */
  nameEn: z.string().trim().optional(),
  capital: z.string().trim().optional(),
  summary: z.string().trim().optional(),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "accent 必须是 #RRGGBB")
    .optional(),
  image: z.string().optional(),
  /**
   * Hero Banner 专用的高清风光背景图（URL / Base64）。
   * 旧档案只有 `image`，读取端应回退到 `heroImage ?? image`。
   */
  heroImage: z.string().trim().optional(),
  /** 图片来源署名，例如 Wikimedia Commons。 */
  imageCredit: z.string().trim().optional(),
  languages: z.array(z.string()).optional(),
  /**
   * 主要宗教信仰，只保留占比超过 1/3 的群体，避免罗列小众教派。
   * 例如「伊斯兰教 99%（逊尼派为主）」「天主教 47% · 无宗教 40%」。
   */
  religion: z.string().trim().optional(),
  /** 地理与四邻示意数据；AI 新国家与内置档案均应提供。 */
  geography: GeographyProfileSchema.optional(),
  bestSeason: z.string().optional(),
  flightFromShanghai: z.string().optional(),
  /**
   * Hero Banner 底部的 4–5 项宏观速览。
   * 第 5 项可用于并列展示「主要宗教及比例」；旧档案仍为 4 项。
   */
  heroStats: z
    .array(HeroStatSchema)
    .min(4)
    .max(5)
    .optional(),
  /**
   * 最著名的 3–6 个核心景点，用于国家档案首页的快速领略板块。
   * 与 Studio 的原子素材库不同，这里是编辑精选，不参与行程排程。
   */
  iconicHighlights: z
    .array(IconicHighlightSchema)
    .min(3)
    .max(6)
    .optional(),
  stats: z
    .array(
      z.object({
        label: z.string(),
        value: z.string(),
        note: z.string().optional(),
      }),
    )
    .optional(),
});

export type GeographyProfile = z.infer<typeof GeographyProfileSchema>;
export type GeographyFeature = z.infer<typeof GeographyFeatureSchema>;

export type PracticalInfo = z.infer<typeof PracticalInfoSchema>;
export type SignatureFood = z.infer<typeof SignatureFoodSchema>;
export type DeepDive = z.infer<typeof DeepDiveSchema>;
export type CountryBriefing = z.infer<typeof CountryBriefingSchema>;

export const FxSnapshotSchema = z.object({
  base: z.string(),
  rates: z.record(z.number()),
  updatedAt: z.string(),
  source: z.enum(["live", "snapshot"]),
});

export type FxSnapshot = z.infer<typeof FxSnapshotSchema>;

/* ------------------------------------------------------------------ */
/* Globe memories (client sandbox, still schema-first)                 */
/* ------------------------------------------------------------------ */

export const PhotoRecordSchema = z.object({
  id: z.string(),
  /** Stable local fingerprint: fileName + size + lastModified. */
  fingerprint: z.string().optional(),
  fileName: z.string(),
  fileSize: z.number().optional(),
  lastModified: z.number().optional(),
  lat: z.number(),
  lng: z.number(),
  takenAt: z.string().optional(),
  countryCode: z.string().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  /** Administrative district / neighbourhood, e.g. 法提赫区. */
  district: z.string().optional(),
  /** Legacy alias kept so older IndexedDB records still parse. */
  admin: z.string().optional(),
  /** Human place hint derived from the file name, used by drawer pills. */
  place: z.string().optional(),
  camera: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  thumbKey: z.string().optional(),
  displayKey: z.string().optional(),
  remoteSrc: z.string().optional(),
  geocodeSource: z
    .enum(["dictionary", "online", "offline", "cache", "demo", "none"])
    .optional(),
  /** How a GPS-less camera photo got coordinates (day-borrow / manual pick). */
  placement: z.enum(["auto-day", "manual", "time-cluster"]).optional(),
  /** `demo` photos live only in memory; local photos come from IndexedDB. */
  source: z.enum(["local", "demo"]).optional(),
  demo: z.boolean().default(false),
});

export type PhotoRecord = z.infer<typeof PhotoRecordSchema>;

export const AlbumRecordSchema = z.object({
  version: z.literal(1),
  photos: z.array(PhotoRecordSchema),
  updatedAt: z.string(),
});

export type AlbumRecord = z.infer<typeof AlbumRecordSchema>;
