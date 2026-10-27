import type {
  AttractionAtom,
  DestinationAtom,
  RestaurantAtom,
  SentimentTag,
} from "@/types/atom";
import type { GeoEntity } from "@/types/schema";
import { formatHours } from "@/lib/atoms/atom-utils";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=900&q=70";

function imagesFor(entity: GeoEntity) {
  if (!entity.image) return [FALLBACK_IMAGE];
  return [entity.image];
}

function halfStep(minutes?: number) {
  if (!minutes) return 2;
  return Math.max(0.5, Math.round((minutes / 60) * 2) / 2);
}

function tagsFor(entity: GeoEntity) {
  return (entity.tags ?? []).filter(Boolean).slice(0, 6);
}

/**
 * Timeline items are `ItineraryItem` → `GeoEntity`; module 3's dossier drawer
 * speaks `DestinationAtom`. This adapter lets a timeline card open the exact
 * same deep-dive drawer without re-fetching the atom library.
 */
export function entityToAtom(
  entity: GeoEntity,
  destination: string,
): DestinationAtom {
  const now = new Date().toISOString();
  if (entity.category === "restaurant" || entity.category === "cafe") {
    const positive = (entity.positiveTags ?? []).map<SentimentTag>((tag) => ({
      tag,
      countText: `${Math.max(100, entity.positiveCount ?? 100)}+`,
      sentiment: "positive",
    }));
    const negative = (entity.negativeTags ?? []).map<SentimentTag>((tag) => ({
      tag,
      countText: `${Math.max(50, entity.negativeCount ?? 50)}+`,
      sentiment: "negative",
    }));
    const neutral = (entity.neutralTags ?? []).map<SentimentTag>((tag) => ({
      tag,
      countText: `${Math.max(20, entity.neutralCount ?? 20)}+`,
      sentiment: "positive",
    }));
    const sentimentTags = [...positive, ...negative, ...neutral].slice(0, 6);
    while (sentimentTags.length < 3) {
      sentimentTags.push({
        tag:
          sentimentTags.length === 0
            ? "菜系与氛围明确"
            : sentimentTags.length === 1
              ? "适合排进当日动线"
              : "建议提前确认营业时间",
        countText: "100+",
        sentiment: sentimentTags.length === 0 ? "positive" : "negative",
      });
    }
    const rating = entity.rating ?? 4.4;
    const priceLevel =
      entity.priceLevel === "¥" ||
      entity.priceLevel === "¥¥" ||
      entity.priceLevel === "¥¥¥" ||
      entity.priceLevel === "¥¥¥¥"
        ? entity.priceLevel
        : "¥¥";
    const atom: RestaurantAtom = {
      id: entity.id,
      kind: "restaurant",
      name: entity.name,
      nameEn: entity.nameEn,
      destination,
      city: entity.city,
      country: entity.country,
      countryCode: entity.countryCode,
      lat: entity.coordinates.lat,
      lng: entity.coordinates.lng,
      address: entity.address,
      categoryLabel:
        tagsFor(entity)[0] ?? (entity.category === "cafe" ? "咖啡与轻食" : "当地餐厅"),
      summary:
        entity.description ??
        `${entity.name} 是 ${entity.city} 行程中的一处用餐节点，口碑与定位来自当前的原子素材。`,
      durationHours: halfStep(entity.durationMin),
      openingHours: entity.bestTime,
      images: imagesFor(entity),
      tags: tagsFor(entity),
      source: entity.source === "ai" ? "ai" : entity.source === "import" ? "paste" : "manual",
      createdAt: now,
      googleRating: rating,
      overallScore: Math.max(60, Math.min(100, Math.round(rating * 20))),
      priceLevel,
      cuisine: entity.signatureDish ?? tagsFor(entity)[0],
      signatureDish: entity.signatureDish,
      sentimentTags,
      summaryEvaluation:
        entity.description ??
        `${entity.name} 的跨平台评价被压缩为正向与负向两类标签，适合在排程时快速判断。`,
    };
    return atom;
  }

  const atom: AttractionAtom = {
    id: entity.id,
    kind: "attraction",
    name: entity.name,
    nameEn: entity.nameEn,
    destination,
    city: entity.city,
    country: entity.country,
    countryCode: entity.countryCode,
    lat: entity.coordinates.lat,
    lng: entity.coordinates.lng,
    address: entity.address,
    categoryLabel: tagsFor(entity)[0] ?? "行程景点",
    summary:
      entity.description ??
      `${entity.name} 已排入 ${destination} 的行程，详细档案由当地坐标与素材库补全。`,
    durationHours: halfStep(entity.durationMin),
    openingHours: entity.bestTime ?? "开放时间以景区当日公示为准。",
    images: imagesFor(entity),
    tags: tagsFor(entity),
    source: entity.source === "ai" ? "ai" : entity.source === "import" ? "paste" : "manual",
    createdAt: now,
    ticketInfo: "门票与预约政策以景区官网或现场公示为准。",
    bestTimeToVisit:
      entity.bestTime ?? "建议安排在当日第一个或最后一个时段，避开人流峰值。",
    routeSuggestion:
      entity.routeTip ?? "把它与同区域的下一个节点串成步行或短途车程动线。",
    historicalBackground:
      entity.description ??
      `${entity.name} 位于 ${entity.city}，当前的深度历史档案尚未写入；可以在左侧素材库重新采集以补全。`,
    precautions: "热门时段注意保管随身物品；宗教或纪念场所请遵守当地着装要求。",
    highlights: tagsFor(entity).slice(0, 6).length
      ? tagsFor(entity).slice(0, 6)
      : [entity.city, "当地动线"],
    rating: entity.rating,
  };
  void formatHours;
  return atom;
}
