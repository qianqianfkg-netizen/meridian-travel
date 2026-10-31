import { NextRequest } from "next/server";
import { searchHotelLibrary, scoreHotel } from "@/lib/hotels";
import { searchPlaceList } from "@/lib/server/geocode";
import { fail, handleError, ok } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type HotelHit = {
  id: string;
  name: string;
  nameEn?: string;
  address: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  source: "library" | "nominatim";
  stars?: number;
};

function nearFrom(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lng = Number(request.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

export async function GET(request: NextRequest) {
  try {
    const query = (request.nextUrl.searchParams.get("q") ?? "").trim();
    if (!query) return ok({ results: [] as HotelHit[] });
    const near = nearFrom(request);

    const library = searchHotelLibrary(query, 6, near).map<HotelHit>((hotel) => ({
      id: hotel.id,
      name: hotel.name,
      nameEn: hotel.nameEn,
      address: hotel.address,
      city: hotel.city,
      country: hotel.country,
      lat: hotel.lat,
      lng: hotel.lng,
      source: "library",
      stars: hotel.stars,
    }));

    let remote: HotelHit[] = [];
    if (library.length === 0) {
      const hits = await searchPlaceList(query, 6, near);
      remote = hits
        .filter((hit) => {
          const label = `${hit.name ?? ""} ${hit.displayName}`;
          return !library.some(
            (entry) =>
              scoreHotel(
                {
                  id: entry.id,
                  name: entry.name,
                  nameEn: entry.nameEn ?? entry.name,
                  city: entry.city,
                  country: entry.country,
                  countryCode: "XX",
                  address: entry.address,
                  lat: entry.lat,
                  lng: entry.lng,
                  aliases: [],
                },
                hit.name ?? label,
              ) > 40,
          );
        })
        .slice(0, Math.max(0, 6 - library.length))
        .map<HotelHit>((hit, index) => ({
          id: `nominatim-${hit.lat.toFixed(4)}-${hit.lng.toFixed(4)}-${index}`,
          name: hit.name?.trim() || hit.displayName.split(",")[0]?.trim() || query,
          address: hit.displayName,
          city: hit.displayName.split(",").slice(-2)[0]?.trim() ?? "",
          country: "",
          lat: hit.lat,
          lng: hit.lng,
          source: "nominatim",
        }));
    }

    return ok({
      results: [...library, ...remote].slice(0, 8),
      geocoder: remote.length ? "nominatim" : "library",
    });
  } catch (error) {
    return handleError(error);
  }
}

export function POST() {
  return fail("请使用 GET 搜索酒店", 405);
}
