import { get, set } from "idb-keyval";
import { GLOBE_STORAGE_PREFIX } from "@/lib/globe/globe-storage";

/**
 * Globe-only preferences. Kept in IndexedDB on purpose: the /globe sandbox is
 * statically guarded against direct browser-storage / trip-store coupling.
 */

const PLACE_LANGUAGE_KEY = `${GLOBE_STORAGE_PREFIX}:pref:place-language`;
const OFFSET_KEY = `${GLOBE_STORAGE_PREFIX}:pref:clock-offset`;

export type PlaceLanguage = "en" | "zh-CN";

export async function loadPlaceLanguage(): Promise<PlaceLanguage | null> {
  try {
    const value = await get<unknown>(PLACE_LANGUAGE_KEY);
    return value === "zh-CN" || value === "en" ? value : null;
  } catch {
    return null;
  }
}

export async function savePlaceLanguage(language: PlaceLanguage): Promise<void> {
  try {
    await set(PLACE_LANGUAGE_KEY, language);
  } catch {
    /* storage may be unavailable in private mode */
  }
}

export async function loadClockOffset(): Promise<number> {
  try {
    const value = await get<unknown>(OFFSET_KEY);
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= 12 ? number : 0;
  } catch {
    return 0;
  }
}

export async function saveClockOffset(hours: number): Promise<void> {
  try {
    await set(OFFSET_KEY, hours);
  } catch {
    /* ignore */
  }
}
