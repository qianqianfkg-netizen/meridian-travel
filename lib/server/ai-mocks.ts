import type { GeoEntity } from "@/types/schema";
import type { AtomsRequest, CompleteSingleRequest } from "@/types/ai";
import type { CountryProfile } from "@/types/schema";

type KnownPlace = {
  code: string;
  nameEn: string;
  capital: string;
  timeZone: string;
  currency: string;
  currencyName: string;
  languages: string[];
  flight: string;
  visa: string;
  season: string;
  accent: string;
  center: [number, number];
  stats: Array<{ label: string; value: string; note?: string }>;
  angle: string;
};

const KNOWN: Array<{ aliases: string[]; place: KnownPlace }> = [
  {
    aliases: ["秘鲁", "peru", "利马", "cusco", "库斯科", "马丘比丘"],
    place: {
      code: "PE",
      nameEn: "Peru",
      capital: "利马",
      timeZone: "America/Lima",
      currency: "PEN",
      currencyName: "秘鲁索尔",
      languages: ["西班牙语", "克丘亚语"],
      flight: "约 30h · 经北美/欧洲转机",
      visa: "持有效申根/美签等可免签入境",
      season: "5–10 月旱季",
      accent: "#b45a3c",
      center: [-12.0464, -77.0428],
      stats: [
        { label: "人口", value: "3,400 万", note: "约 1/3 在利马" },
        { label: "海岸线", value: "2,414 km", note: "太平洋东岸" },
        { label: "世界遗产", value: "12+ 项", note: "含马丘比丘" },
        { label: "海拔跨度", value: "0–6,768m", note: "从沙漠到雪峰" },
      ],
      angle: "一条被安第斯山折叠的国家，海岸、山地与亚马逊是三种时间。",
    },
  },
  {
    aliases: ["老挝", "laos", "万象", "琅勃拉邦", "luang prabang"],
    place: {
      code: "LA",
      nameEn: "Laos",
      capital: "万象",
      timeZone: "Asia/Vientiane",
      currency: "LAK",
      currencyName: "老挝基普",
      languages: ["老挝语", "法语"],
      flight: "约 5h · 经昆明/曼谷",
      visa: "落地签 / 电子签",
      season: "11–2 月凉季",
      accent: "#9a6b3f",
      center: [17.9757, 102.6331],
      stats: [
        { label: "人口", value: "760 万", note: "东南亚最小之一" },
        { label: "湄公河", value: "1,846 km", note: "纵贯全境" },
        { label: "森林覆盖", value: "约 58%", note: "水电与木材之国" },
        { label: "铁路", value: "中老铁路", note: "2021 年通车" },
      ],
      angle: "陆锁国正在变成陆联国，但速度与代价并不平均。",
    },
  },
  {
    aliases: ["坦桑尼亚", "tanzania", "塞伦盖蒂", "serengeti", "桑给巴尔", "zanzibar"],
    place: {
      code: "TZ",
      nameEn: "Tanzania",
      capital: "多多马",
      timeZone: "Africa/Dar_es_Salaam",
      currency: "TZS",
      currencyName: "坦桑尼亚先令",
      languages: ["斯瓦希里语", "英语"],
      flight: "约 16h · 经亚的斯亚贝巴/多哈",
      visa: "电子签 / 落地签",
      season: "6–10 月旱季",
      accent: "#b1783e",
      center: [-2.3333, 34.8333],
      stats: [
        { label: "人口", value: "6,700 万", note: "东非第二" },
        { label: "保护区", value: "约 30%", note: "国土占比" },
        { label: "大迁徙", value: "约 150 万头", note: "角马与斑马" },
        { label: "最高峰", value: "5,895m", note: "乞力马扎罗" },
      ],
      angle: "旅游收入与草原生态之间，是一场需要精算的长期交易。",
    },
  },
  {
    aliases: ["冰岛", "iceland", "雷克雅未克"],
    place: {
      code: "IS",
      nameEn: "Iceland",
      capital: "雷克雅未克",
      timeZone: "Atlantic/Reykjavik",
      currency: "ISK",
      currencyName: "冰岛克朗",
      languages: ["冰岛语", "英语"],
      flight: "约 17h · 经哥本哈根",
      visa: "申根短期签",
      season: "6–8 月 / 2–3 月极光",
      accent: "#4f6f78",
      center: [64.1466, -21.9426],
      stats: [
        { label: "人口", value: "39 万", note: "少于北京一个街道" },
        { label: "地热供暖", value: "约 90%", note: "家庭" },
        { label: "游客", value: "220 万", note: "约为人口 5.6 倍" },
        { label: "板块", value: "北美/欧亚", note: "裂谷横穿" },
      ],
      angle: "在两大板块的裂缝上，建立一个没有军队的国家。",
    },
  },
  {
    aliases: ["日本", "japan", "京都", "东京"],
    place: {
      code: "JP",
      nameEn: "Japan",
      capital: "东京",
      timeZone: "Asia/Tokyo",
      currency: "JPY",
      currencyName: "日元",
      languages: ["日语"],
      flight: "约 3h · PVG → KIX",
      visa: "个人旅游签",
      season: "3–4 月 / 11–12 月",
      accent: "#b4472f",
      center: [35.0116, 135.7681],
      stats: [
        { label: "人口", value: "1.24 亿", note: "连续减少" },
        { label: "森林率", value: "68%", note: "发达国家第一" },
        { label: "访日游客", value: "3,687 万", note: "2024 年" },
        { label: "空置住宅", value: "900 万", note: "地方消亡" },
      ],
      angle: "把外来文明拆成零件，再装成自己的样子。",
    },
  },
];

const GENERIC_STATS = [
  { label: "人口", value: "待联网核验", note: "AI 演示模式" },
  { label: "首都", value: "待联网核验", note: "AI 演示模式" },
  { label: "主要产业", value: "待联网核验", note: "AI 演示模式" },
  { label: "最佳季节", value: "待联网核验", note: "AI 演示模式" },
];

function knownPlace(query: string) {
  const lower = query.toLowerCase();
  const hit = KNOWN.find(({ aliases }) =>
    aliases.some((alias) => lower.includes(alias.toLowerCase())),
  );
  return hit ? { place: hit.place, name: hit.aliases[0] } : null;
}

function hash(input: string) {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

export function mockBriefing(query: string): CountryProfile {
  const known = knownPlace(query);
  const place = known?.place;
  const name = known?.name ?? query.split(/[，,。\s]/)[0]!.slice(0, 16);
  const summary = place
    ? `${place.angle}「${query}」值得从地图、财政与普通人的日常三条线一起读。`
    : `把「${query}」放回它所在的地图与历史里，答案通常比攻略更长。`;
  return {
    code: place?.code ?? "XX",
    name,
    nameEn: place?.nameEn ?? "Field Study",
    capital: place?.capital ?? "待核验",
    timeZone: place?.timeZone ?? "UTC",
    currency: place?.currency ?? "USD",
    currencyName: place?.currencyName ?? "美元",
    languages: place?.languages ?? ["当地语言"],
    flightFromShanghai: place?.flight ?? "需中转，具体航线待联网核验",
    visa: place?.visa ?? "请以最新官方签证政策为准",
    bestSeason: place?.season ?? "待联网核验",
    accent: place?.accent ?? "#8a6b4f",
    image: "",
    summary,
    issue: "ISSUE · AI DEMO",
    stats: place?.stats ?? GENERIC_STATS,
    sections: [
      {
        kicker: "01 · 引子",
        heading: `为什么现在要看${name}`,
        paragraphs: [
          `${summary} 演示模式先给出一个可读的骨架：先确认它在地图上的位置，再看它如何被贸易、能源、人口与安全结构推着走。`,
          `真正抵达之前，建议把「必去清单」换成三个问题：这里靠什么赚钱？谁掌握土地与水源？年轻人为什么留下或离开？这些问题的答案，通常决定你看到的是橱窗还是生活。`,
        ],
        pullQuote: "先看地图，再看财政，最后才看风景。",
      },
      {
        kicker: "02 · 现在",
        heading: "今天真正运转这个国家的结构",
        paragraphs: [
          place
            ? `首都${place.capital}集中了政治与金融功能，但真正决定日常的往往是资源、农业与旅游的季节性现金流。${place.angle}`
            : `在没有联网资料的情况下，不要急着引用具体 GDP 数字。先看产业结构与外部依赖：这个国家用什么东西换外汇，谁在为基础设施付账，旅游收入又流向了谁。`,
          "旅游越成为增长叙事，越需要问它的就业质量、用水与土地成本。一个目的地对游客越友好，未必对本地人越友好——这两件事经常被混为一谈。",
        ],
        pullQuote: "一个国家的真实价格，藏在它愿意牺牲什么里。",
      },
      {
        kicker: "03 · 历史",
        heading: "制度不是背景，是今天的地形",
        paragraphs: [
          "边界、语言、宗教与殖民遗产塑造了行政能力，也塑造了地方与国家之间的讨价还价方式。理解这些，比记住王朝年表更能解释今天的城市形态。",
          "如果要做一次真正的旅行阅读，选一个具体的制度切口：土地所有权、铁路走向、保护区政策或教育语言。沿着它走，你会看到风景背后的分配逻辑。",
        ],
      },
      {
        kicker: "04 · 未来",
        heading: "接下来五年，值得盯住的三件事",
        paragraphs: [
          "第一是气候与水资源，第二是人口流动，第三是基础设施的维护成本。它们不会出现在宣传册上，却会决定下一个十年的日常。",
          "这也是为什么本页标记为演示模式：等你配置 LLM_API_KEY，Meridian 会联网检索真实资料，再把这四段写成有出处、有观点的风物志，而不是模板。",
        ],
        pullQuote: "旅行的终点不是抵达，而是理解自己站在什么结构里。",
      },
    ],
  };
}

const CITY_CENTERS: Array<{ names: string[]; center: [number, number] }> = [
  { names: ["利马", "lima", "秘鲁", "peru"], center: [-12.0464, -77.0428] },
  { names: ["库斯科", "cusco", "马丘比丘"], center: [-13.5319, -71.9675] },
  { names: ["万象", "vientiane", "老挝", "laos"], center: [17.9757, 102.6331] },
  { names: ["琅勃拉邦", "luang prabang"], center: [19.8833, 102.1333] },
  { names: ["塞伦盖蒂", "serengeti", "坦桑尼亚", "tanzania"], center: [-2.3333, 34.8333] },
  { names: ["阿鲁沙", "arusha"], center: [-3.3869, 36.683] },
  { names: ["桑给巴尔", "zanzibar"], center: [-6.1659, 39.2026] },
  { names: ["京都", "kyoto"], center: [35.0116, 135.7681] },
  { names: ["东京", "tokyo"], center: [35.6762, 139.6503] },
  { names: ["巴黎", "paris"], center: [48.8566, 2.3522] },
  { names: ["罗马", "rome", "roma"], center: [41.9028, 12.4964] },
  { names: ["雷克雅未克", "reykjavik"], center: [64.1466, -21.9426] },
  { names: ["马拉喀什", "marrakech"], center: [31.6295, -7.9811] },
  { names: ["上海", "shanghai"], center: [31.2304, 121.4737] },
  { names: ["曼谷", "bangkok"], center: [13.7563, 100.5018] },
  { names: ["伊斯坦布尔", "istanbul"], center: [41.0082, 28.9784] },
];

export function centerFor(destination: string, country?: string): [number, number] {
  const haystack = `${destination} ${country ?? ""}`.toLowerCase();
  return (
    CITY_CENTERS.find(({ names }) =>
      names.some((name) => haystack.includes(name.toLowerCase())),
    )?.center ?? [0, 0]
  );
}

function jitter([lat, lng]: [number, number], seed: string, index: number) {
  const base = hash(seed) + index * 97;
  return {
    lat: Math.max(-84, Math.min(84, lat + (((base % 60) - 30) / 1200) * 0.9)),
    lng: Math.max(-179, Math.min(179, lng + ((((base >> 4) % 60) - 30) / 1200) * 0.9)),
  };
}

const ATTRACTION_NAMES = [
  "老城与主广场",
  "中央市场",
  "国家博物馆",
  "河畔日落步道",
  "山丘观景台",
  "本地工艺街区",
];

const RESTAURANT_NAMES = [
  "市场边的小馆",
  "河畔家庭餐厅",
  "老城烘焙与咖啡",
  "本地香料厨房",
  "屋顶晚餐",
  "街角烧烤摊",
];

export function mockAttractions(request: AtomsRequest): GeoEntity[] {
  const center = centerFor(request.destination, request.country);
  const theme = request.theme ?? "";
  const city = request.destination.split(/[，,·]/)[0]!.trim();
  const country = request.country ?? "目的地";
  const names =
    /迁徙|safari|草原|serengeti/i.test(`${request.destination} ${theme}`)
      ? ["塞伦盖蒂草原", "马拉河渡口", "恩戈罗恩戈罗火山口", "阿鲁沙咖啡庄园"]
      : ATTRACTION_NAMES;
  return Array.from({ length: request.count }, (_, index) => {
    const coords = jitter(center, request.destination, index + 1);
    return {
      id: `mock-attraction-${hash(request.destination + index).toString(36)}`,
      name: names[index % names.length]!,
      nameEn: `Local field note ${index + 1}`,
      city,
      country,
      countryCode: undefined,
      category: index === 3 ? "nature" : "attraction",
      coordinates: { lat: coords.lat, lng: coords.lng },
      address: `${city} · 演示坐标，请在使用前核对`,
      description:
        "演示模式生成的目的地原子：没有实时联网，因此仅提供动线骨架和观察角度。配置 LLM_API_KEY 后会替换为基于真实资料的地点、坐标与开放信息。",
      durationMin: [60, 90, 120][index % 3],
      rating: 4.3 + ((index % 4) * 0.1),
      tags: ["演示模式", "需核验", theme ? `${theme}主题` : "城市漫步"],
      bestTime: index % 2 === 0 ? "清晨 07:00–09:00，人少且光线柔和" : "傍晚 16:30–18:00，避开正午人流",
      routeTip: `与下一站保持步行/短途车程，建议从${city}中心出发，按顺时针方向串联。`,
      source: "curated" as const,
    };
  });
}

export function mockRestaurants(request: AtomsRequest): GeoEntity[] {
  const center = centerFor(request.destination, request.country);
  const city = request.destination.split(/[，,·]/)[0]!.trim();
  const country = request.country ?? "目的地";
  return Array.from({ length: request.count }, (_, index) => {
    const coords = jitter(center, request.destination, index + 31);
    return {
      id: `mock-restaurant-${hash(request.destination + index + "r").toString(36)}`,
      name: RESTAURANT_NAMES[index % RESTAURANT_NAMES.length]!,
      nameEn: `Table note ${index + 1}`,
      city,
      country,
      category: index === 2 ? "cafe" : "restaurant",
      coordinates: { lat: coords.lat, lng: coords.lng },
      address: `${city} · 演示坐标，请在使用前核对`,
      description:
        "演示模式生成的餐厅样本：用于验证素材库与时间轴交互，不代表真实商户或评价。配置 LLM_API_KEY 并联网后会生成带来源的真实餐厅卡片。",
      durationMin: 75,
      rating: 4.1 + ((index % 4) * 0.1),
      priceLevel: ["¥", "¥¥", "¥¥¥"][index % 3],
      signatureDish: ["本地炖菜", "炭烤河鲜", "香料烤肉"][index % 3],
      positiveTags: ["分量足", "本地人多", "适合晚餐"],
      negativeTags: ["可能需要排队", "菜单英文有限"],
      neutralTags: ["现金/刷卡混合", "建议提前确认营业时间"],
      positiveCount: 3,
      negativeCount: 2,
      neutralCount: 2,
      tags: ["演示模式", "餐厅", "需核验"],
      bestTime: "19:00 前后，避开 12:00–13:00 的本地午市高峰",
      routeTip: "放在当天最后一个景点之后，步行或 10 分钟车程内为佳。",
      source: "curated" as const,
    };
  });
}

export function mockCompleteSingle(request: CompleteSingleRequest): GeoEntity {
  const center = centerFor(request.city ?? request.name, request.country);
  const coords = jitter(center, request.name, 7);
  const isRestaurant = request.kind === "restaurant";
  const isHotel = request.kind === "hotel";
  return {
    id: `mock-single-${hash(request.name).toString(36)}`,
    name: request.name,
    nameEn: undefined,
    city: request.city ?? request.country ?? "目的地",
    country: request.country ?? "目的地",
    category: isRestaurant ? "restaurant" : isHotel ? "hotel" : "attraction",
    coordinates: { lat: coords.lat, lng: coords.lng },
    address: `${request.city ?? request.name} · 演示坐标，请核对`,
    description:
      "演示模式补全：只有基础骨架。配置 AI 后会结合 Tavily 检索与模型知识补全地址、开放时间、动线与真实评价标签。",
    durationMin: isHotel ? 0 : isRestaurant ? 75 : 90,
    rating: 4.2,
    tags: ["演示模式", "需核验"],
    positiveTags: isRestaurant ? ["环境舒适", "本地口碑"] : undefined,
    negativeTags: isRestaurant ? ["高峰期嘈杂"] : undefined,
    neutralTags: isRestaurant ? ["建议预约"] : undefined,
    bestTime: isHotel ? undefined : "上午或傍晚，避开正午",
    routeTip: "与同城相邻节点合并安排，减少折返。",
    source: "curated",
  };
}

export const AI_DISCLAIMER =
  "当前为演示模式：未配置 LLM_API_KEY，内容由内置高质量骨架生成，具体事实与坐标请核验。";
