import type { Trip } from "@/types/schema";

export const coverFallback: Record<string, string> = {
  JP: "/art/kyoto-cover.svg",
  FR: "/art/paris-cover.svg",
  IS: "/art/iceland-cover.svg",
  IT: "/art/kyoto-alt.svg",
  TR: "/art/turkey-cover.svg",
  KH: "/art/cambodia-cover.svg",
  KE: "/art/kenya-cover.svg",
  LA: "/art/laos-cover.svg",
  PE: "/art/peru-cover.svg",
  TZ: "/art/tanzania-cover.svg",
  MA: "/art/globe-cover.svg",
};

export type DestinationWallpaper = {
  id: string;
  label: string;
  image: string;
  credit: string;
  kind: "local-art" | "photo";
};

const UNSPLASH = (id: string, width = 1600) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=82`;

const DESTINATION_WALLPAPERS: Record<string, DestinationWallpaper[]> = {
  JP: [
    {
      id: "jp-kyoto-art",
      label: "京都 · 朱红鸟居",
      image: "/art/kyoto-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "jp-kyoto-alt",
      label: "京都 · 苔绿与鸭川",
      image: "/art/kyoto-alt.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "jp-fushimi",
      label: "伏见稻荷 · 千本鸟居",
      image: UNSPLASH("1478436127897-769e1b3f0f36"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  FR: [
    {
      id: "fr-paris-art",
      label: "巴黎 · 左岸的屋顶",
      image: "/art/paris-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "fr-eiffel",
      label: "巴黎 · 铁塔与塞纳河",
      image: UNSPLASH("1502602898657-3e91760cbb34"),
      credit: "Unsplash",
      kind: "photo",
    },
    {
      id: "fr-louvre",
      label: "巴黎 · 宫殿与长廊",
      image: UNSPLASH("1499856871958-5b9627545d1a"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  IS: [
    {
      id: "is-art",
      label: "冰岛 · 极光与黑沙滩",
      image: "/art/iceland-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "is-road",
      label: "冰岛 · 一号公路",
      image: UNSPLASH("1504893524553-b855bce32c67"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  TR: [
    {
      id: "tr-art",
      label: "土耳其 · 博斯普鲁斯",
      image: "/art/turkey-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "tr-istanbul",
      label: "伊斯坦布尔 · 穹顶与宣礼塔",
      image: UNSPLASH("1524231757912-21f4fe3a7200"),
      credit: "Unsplash",
      kind: "photo",
    },
    {
      id: "tr-cappadocia",
      label: "卡帕多奇亚 · 热气球",
      image: UNSPLASH("1570939274717-7eda259b50ed"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  KH: [
    {
      id: "kh-art",
      label: "柬埔寨 · 吴哥日出",
      image: "/art/cambodia-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "kh-angkor",
      label: "暹粒 · 吴哥窟回廊",
      image: UNSPLASH("1508009603885-50cf7c579365"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  KE: [
    {
      id: "ke-art",
      label: "肯尼亚 · 草原与金合欢",
      image: "/art/kenya-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
    {
      id: "ke-mara",
      label: "马赛马拉 · 迁徙季",
      image: UNSPLASH("1516426122078-c23e76319801"),
      credit: "Unsplash",
      kind: "photo",
    },
  ],
  LA: [
    {
      id: "la-art",
      label: "老挝 · 湄公河晨雾",
      image: "/art/laos-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
  ],
  PE: [
    {
      id: "pe-art",
      label: "秘鲁 · 安第斯梯田",
      image: "/art/peru-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
  ],
  TZ: [
    {
      id: "tz-art",
      label: "坦桑尼亚 · 塞伦盖蒂",
      image: "/art/tanzania-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
  ],
  MA: [
    {
      id: "ma-art",
      label: "摩洛哥 · 蓝色山城",
      image: "/art/globe-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    },
  ],
};

export function destinationWallpapers(trip: Trip): DestinationWallpaper[] {
  const code = trip.countryCode ?? "JP";
  const wallpapers = DESTINATION_WALLPAPERS[code] ?? [];
  const merged = [...wallpapers];
  // Always leave the traveller with something local even for unknown codes.
  for (const [fallbackCode, fallback] of Object.entries(DESTINATION_WALLPAPERS)) {
    if (merged.length >= 4) break;
    if (fallbackCode === code) continue;
    const candidate = fallback[0];
    if (candidate && !merged.some((item) => item.image === candidate.image)) {
      merged.push({
        ...candidate,
        id: `${fallbackCode}-fallback`,
        label: candidate.label,
      });
    }
  }
  if (!merged.length) {
    merged.push({
      id: "generic-art",
      label: "Meridian · 地球封面",
      image: "/art/globe-cover.svg",
      credit: "Meridian 内建 SVG 艺术封面",
      kind: "local-art",
    });
  }
  return merged;
}

export function firstTripImage(trip: Trip): string | undefined {
  const sorted = [...trip.items].sort(
    (a, b) => a.dayIndex - b.dayIndex || a.sortOrder - b.sortOrder,
  );
  // "首日首景" means a real place or meal, not the airport transfer or hotel.
  const firstDay = sorted.filter((item) => item.dayIndex === 0);
  // "首日首景" prioritises a real attraction; a meal is the fallback.
  const preferred =
    firstDay.find((item) => Boolean(item.image) && item.kind === "activity")
      ?.image ??
    firstDay.find((item) => Boolean(item.image) && item.kind === "meal")?.image;
  if (preferred) return preferred;
  const anyFirstDay = firstDay.find((item) => Boolean(item.image))?.image;
  if (anyFirstDay) return anyFirstDay;
  const firstDayEntity = firstDay
    .map((item) => trip.entities.find((entity) => entity.id === item.entityId))
    .find((entity) => entity && entity.category !== "hotel" && entity.image);
  return (
    firstDayEntity?.image ??
    trip.entities.find(
      (entity) => entity.category !== "hotel" && Boolean(entity.image),
    )?.image ??
    trip.entities.find((entity) => entity.image)?.image
  );
}

export function resolveCover(trip: Trip): string | undefined {
  // A saved snapshot always wins; it is how the studio persists the default
  // 「首日首景」cover at save time.
  if (trip.cover.image) return trip.cover.image;
  return firstTripImage(trip);
}

export function galleryImages(trip: Trip): string[] {
  const images = new Map<string, string>();
  const add = (image?: string) => {
    if (!image) return;
    const key = image.split("?")[0] ?? image;
    const existing = images.get(key);
    // Keep the largest rendition available for the cover preview.
    if (!existing || image.length > existing.length) images.set(key, image);
  };
  trip.items.forEach((item) => add(item.image));
  trip.entities.forEach((entity) => add(entity.image));
  return [...images.values()];
}

export async function compressImageToDataUrl(
  file: File,
  maxSize = 1600,
  quality = 0.82,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("请选择图片文件");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("图片读取失败"));
      element.src = objectUrl;
    });
    const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器不支持 Canvas");
    context.drawImage(image, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/")) throw new Error("图片压缩失败");
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
