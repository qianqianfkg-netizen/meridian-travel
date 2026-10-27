import type { Coordinates } from "@/types/schema";

/**
 * Built-in hotel coordinate library.
 *
 * The full Nominatim lookup is optional and rate-limited; this curated list
 * makes the hotel slot usable offline and instantly demos "type a name → get
 * address + coordinates". Names are deliberately kept in the same form a
 * Chinese traveller would type (and include the English aliases).
 */
export type HotelPlace = {
  id: string;
  name: string;
  nameEn: string;
  city: string;
  country: string;
  countryCode: string;
  address: string;
  lat: number;
  lng: number;
  aliases: string[];
  stars?: number;
};

export const HOTEL_LIBRARY: HotelPlace[] = [
  {
    id: "hotel-park-hyatt-siem-reap",
    name: "暹粒柏悦酒店",
    nameEn: "Park Hyatt Siem Reap",
    city: "暹粒",
    country: "柬埔寨",
    countryCode: "KH",
    address: "Sivutha Boulevard, Siem Reap, Cambodia",
    lat: 13.3538,
    lng: 103.8596,
    aliases: ["Park Hyatt Siem Reap", "柏悦暹粒", "暹粒柏悦"],
    stars: 5,
  },
  {
    id: "hotel-raffles-siem-reap",
    name: "暹粒莱佛士酒店",
    nameEn: "Raffles Grand Hotel d'Angkor",
    city: "暹粒",
    country: "柬埔寨",
    countryCode: "KH",
    address: "1 Vithei Charles de Gaulle, Siem Reap, Cambodia",
    lat: 13.3621,
    lng: 103.8599,
    aliases: ["Raffles Siem Reap", "莱佛士吴哥"],
    stars: 5,
  },
  {
    id: "hotel-sofitel-angkor",
    name: "吴哥索菲特酒店",
    nameEn: "Sofitel Angkor Phokeethra",
    city: "暹粒",
    country: "柬埔寨",
    countryCode: "KH",
    address: "Vithei Charles de Gaulle, Siem Reap, Cambodia",
    lat: 13.3577,
    lng: 103.8685,
    aliases: ["Sofitel Angkor", "索菲特吴哥"],
    stars: 5,
  },
  {
    id: "hotel-pera-palace",
    name: "伊斯坦布尔佩拉宫酒店",
    nameEn: "Pera Palace Hotel",
    city: "伊斯坦布尔",
    country: "土耳其",
    countryCode: "TR",
    address: "Meşrutiyet Caddesi No:52, Beyoğlu, İstanbul, Türkiye",
    lat: 41.0317,
    lng: 28.974,
    aliases: ["Pera Palace", "佩拉宫", "Pera Palace Hotel Jumeirah"],
    stars: 5,
  },
  {
    id: "hotel-four-seasons-istanbul",
    name: "伊斯坦布尔四季酒店",
    nameEn: "Four Seasons Hotel Istanbul at Sultanahmet",
    city: "伊斯坦布尔",
    country: "土耳其",
    countryCode: "TR",
    address: "Tevkifhane Sokak No:1, Sultanahmet, İstanbul, Türkiye",
    lat: 41.0056,
    lng: 28.9777,
    aliases: ["Four Seasons Sultanahmet", "苏丹艾哈迈德四季"],
    stars: 5,
  },
  {
    id: "hotel-museum-cappadocia",
    name: "卡帕多奇亚博物馆酒店",
    nameEn: "Museum Hotel Cappadocia",
    city: "卡帕多奇亚",
    country: "土耳其",
    countryCode: "TR",
    address: "Tekeli Mah. Eski Mahalle, Uçhisar, Nevşehir, Türkiye",
    lat: 38.6306,
    lng: 34.806,
    aliases: ["Museum Hotel", "博物馆酒店"],
    stars: 5,
  },
  {
    id: "hotel-four-seasons-kyoto",
    name: "京都四季酒店",
    nameEn: "Four Seasons Hotel Kyoto",
    city: "京都",
    country: "日本",
    countryCode: "JP",
    address: "445-3 Myohoin Maekawa-cho, Higashiyama-ku, Kyoto, Japan",
    lat: 35.0036,
    lng: 135.7752,
    aliases: ["Four Seasons Kyoto", "京都四季"],
    stars: 5,
  },
  {
    id: "hotel-ace-kyoto",
    name: "京都 ACE 酒店",
    nameEn: "Ace Hotel Kyoto",
    city: "京都",
    country: "日本",
    countryCode: "JP",
    address: "245-2 Kurumayacho, Nakagyo-ku, Kyoto, Japan",
    lat: 35.0088,
    lng: 135.7593,
    aliases: ["Ace Hotel Kyoto", "Ace Kyoto"],
    stars: 4,
  },
  {
    id: "hotel-gion-ryokan",
    name: "祇园畑中",
    nameEn: "Gion Hatanaka",
    city: "京都",
    country: "日本",
    countryCode: "JP",
    address: "505 Minamimachi, Yasaka Torii-mae, Higashiyama-ku, Kyoto, Japan",
    lat: 35.0006,
    lng: 135.7786,
    aliases: ["Gion Hatanaka", "祇園畑中"],
    stars: 4,
  },
  {
    id: "hotel-ritz-paris",
    name: "巴黎丽兹酒店",
    nameEn: "Ritz Paris",
    city: "巴黎",
    country: "法国",
    countryCode: "FR",
    address: "15 Place Vendôme, 75001 Paris, France",
    lat: 48.8686,
    lng: 2.3284,
    aliases: ["Ritz Paris", "丽兹"],
    stars: 5,
  },
  {
    id: "hotel-grands-boulevards",
    name: "巴黎大道大酒店",
    nameEn: "Hôtel des Grands Boulevards",
    city: "巴黎",
    country: "法国",
    countryCode: "FR",
    address: "17 Boulevard Poissonnière, 75002 Paris, France",
    lat: 48.8715,
    lng: 2.3442,
    aliases: ["Hotel des Grands Boulevards", "Grands Boulevards"],
    stars: 4,
  },
  {
    id: "hotel-fosshotel-reykjavik",
    name: "雷克雅未克福斯酒店",
    nameEn: "Fosshotel Reykjavík",
    city: "雷克雅未克",
    country: "冰岛",
    countryCode: "IS",
    address: "Þórunnartún 1, 105 Reykjavík, Iceland",
    lat: 64.1442,
    lng: -21.9135,
    aliases: ["Fosshotel Reykjavik", "福斯酒店"],
    stars: 4,
  },
  {
    id: "hotel-canopy-reykjavik",
    name: "雷克雅未克 Canopy 酒店",
    nameEn: "Canopy by Hilton Reykjavik City Centre",
    city: "雷克雅未克",
    country: "冰岛",
    countryCode: "IS",
    address: "Smiðjustígur 6, 101 Reykjavík, Iceland",
    lat: 64.1466,
    lng: -21.9331,
    aliases: ["Canopy Reykjavik", "Canopy by Hilton"],
    stars: 4,
  },
  {
    id: "hotel-serena-nairobi",
    name: "内罗毕塞雷娜酒店",
    nameEn: "Serena Hotel Nairobi",
    city: "内罗毕",
    country: "肯尼亚",
    countryCode: "KE",
    address: "Kenyatta Avenue, Nairobi, Kenya",
    lat: -1.2856,
    lng: 36.8175,
    aliases: ["Serena Nairobi", "内罗毕塞雷娜"],
    stars: 5,
  },
  {
    id: "hotel-fairmont-mara",
    name: "马赛马拉费尔蒙酒店",
    nameEn: "Fairmont Mara Safari Club",
    city: "马赛马拉",
    country: "肯尼亚",
    countryCode: "KE",
    address: "Mara North Conservancy, Maasai Mara, Kenya",
    lat: -1.0554,
    lng: 35.1189,
    aliases: ["Fairmont Mara", "费尔蒙马赛马拉"],
    stars: 5,
  },
  {
    id: "hotel-fushimi-inari-ryokan",
    name: "伏见稻荷温泉旅馆",
    nameEn: "Fushimi Inari Onsen Ryokan",
    city: "京都",
    country: "日本",
    countryCode: "JP",
    address: "Fukakusa, Fushimi-ku, Kyoto, Japan",
    lat: 34.9671,
    lng: 135.7727,
    aliases: ["伏见稻荷温泉", "Fushimi Ryokan"],
    stars: 4,
  },
];

function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/[\s·・,，.。()（）\-_/]+/g, "")
    .trim();
}

/** Score a built-in hotel against a free-text query (higher is better). */
export function scoreHotel(hotel: HotelPlace, query: string) {
  const needle = normalise(query);
  if (!needle) return 0;
  const candidates = [
    hotel.name,
    hotel.nameEn,
    ...hotel.aliases,
    `${hotel.name}${hotel.city}`,
    `${hotel.nameEn}${hotel.city}`,
  ].map(normalise);
  let score = 0;
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (candidate === needle) score = Math.max(score, 100);
    else if (candidate.startsWith(needle)) score = Math.max(score, 80);
    else if (candidate.includes(needle)) score = Math.max(score, 60);
    else if (needle.includes(candidate)) score = Math.max(score, 40);
  }
  return score;
}

export function searchHotelLibrary(
  query: string,
  limit = 6,
  near?: Coordinates,
): HotelPlace[] {
  const scored = HOTEL_LIBRARY.map((hotel) => ({
    hotel,
    score: scoreHotel(hotel, query),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (near) {
        const da = (a.hotel.lat - near.lat) ** 2 + (a.hotel.lng - near.lng) ** 2;
        const db = (b.hotel.lat - near.lat) ** 2 + (b.hotel.lng - near.lng) ** 2;
        return da - db;
      }
      return a.hotel.name.localeCompare(b.hotel.name);
    });
  return scored.slice(0, limit).map((entry) => entry.hotel);
}

export function findHotelByName(name: string): HotelPlace | null {
  const needle = normalise(name);
  if (!needle) return null;
  return (
    HOTEL_LIBRARY.find((hotel) => normalise(hotel.name) === needle) ??
    HOTEL_LIBRARY.find((hotel) => normalise(hotel.nameEn) === needle) ??
    HOTEL_LIBRARY.find((hotel) => scoreHotel(hotel, name) >= 40) ??
    null
  );
}

export function toHotelPlace(input: {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  city?: string;
  country?: string;
  source?: "library" | "nominatim" | "manual";
}): HotelPlace {
  return {
    id: `hotel-${normalise(input.name).slice(0, 24) || "custom"}`,
    name: input.name,
    nameEn: input.name,
    city: input.city ?? "",
    country: input.country ?? "",
    countryCode: "XX",
    address: input.address ?? "",
    lat: input.lat,
    lng: input.lng,
    aliases: [],
  };
}
