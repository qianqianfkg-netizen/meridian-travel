import type { GeoEntity } from "@/types/schema";
import type { CompleteSingleRequest } from "@/types/ai";

function hash(input: string) {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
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

function centerFor(destination: string, country?: string): [number, number] {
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
