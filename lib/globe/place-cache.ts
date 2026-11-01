import { del, get, keys, set } from "idb-keyval";
import { GLOBE_STORAGE_PREFIX } from "@/lib/globe/globe-storage";
import type { ResolvedPlace } from "@/types/globe";

/**
 * Persistent reverse-geocode cache keyed by a ~11 km grid (lat/lng rounded to
 * one decimal) plus the label language. One city only ever pays one request.
 */

const CACHE_PREFIX = `${GLOBE_STORAGE_PREFIX}:place-cache:`;

function cacheKey(language: string, lat: number, lng: number): string {
  return `${CACHE_PREFIX}${language}:${lat.toFixed(1)},${lng.toFixed(1)}`;
}

export async function readCachedPlace(
  language: string,
  lat: number,
  lng: number,
): Promise<ResolvedPlace | null> {
  try {
    const value = await get<unknown>(cacheKey(language, lat, lng));
    if (!value || typeof value !== "object") return null;
    const place = value as ResolvedPlace;
    if (
      typeof place.country !== "string" ||
      typeof place.city !== "string" ||
      !place.city.trim()
    ) {
      return null;
    }
    return place;
  } catch {
    return null;
  }
}

export async function writeCachedPlace(
  language: string,
  lat: number,
  lng: number,
  place: ResolvedPlace,
): Promise<void> {
  try {
    await set(cacheKey(language, lat, lng), place);
  } catch {
    /* cache is best-effort */
  }
}

export async function clearPlaceCache(): Promise<void> {
  try {
    const allKeys = await keys();
    await Promise.all(
      allKeys
        .filter(
          (key): key is string =>
            typeof key === "string" && key.startsWith(CACHE_PREFIX),
        )
        .map((key) => del(key).catch(() => undefined)),
    );
  } catch {
    /* ignore */
  }
}
