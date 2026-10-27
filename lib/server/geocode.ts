import type { DestinationAtom } from "@/types/atom";

/**
 * Nominatim calibration.
 *
 * The LLM is good at naming places and bad at decimal degrees. We only call
 * Nominatim when coordinates are missing or obviously broken, cap it at a few
 * lookups per request, and respect the public usage policy (one request per
 * second + a descriptive User-Agent). Any failure is silent: the atom keeps
 * the model's coordinates and the UI labels them as approximate.
 */

const ENDPOINT = "https://nominatim.openstreetmap.org/search";
const USER_AGENT =
  "MeridianTravelWorkbench/0.3 (local personal project; +https://example.invalid/meridian)";

export type GeocodeHit = {
  lat: number;
  lng: number;
  displayName: string;
  name?: string;
};

const cache = new Map<string, GeocodeHit | null>();
let lastRequestAt = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function usableCoords(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  // (0, 0) is the classic "I don't know" coordinate from a model.
  if (Math.abs(lat) < 0.01 && Math.abs(lng) < 0.01) return false;
  return true;
}

export async function geocodePlace(query: string): Promise<GeocodeHit | null> {
  const needle = query.trim();
  if (!needle) return null;
  if (process.env.NOMINATIM_DISABLED === "1") return null;
  if (cache.has(needle)) return cache.get(needle) ?? null;

  const wait = 1100 - (Date.now() - lastRequestAt);
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  try {
    const params = new URLSearchParams({
      q: needle,
      format: "jsonv2",
      limit: "1",
      addressdetails: "0",
    });
    const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) {
      cache.set(needle, null);
      return null;
    }
    const rows = (await response.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
    }>;
    const row = rows[0];
    const lat = Number(row?.lat);
    const lng = Number(row?.lon);
    if (!usableCoords(lat, lng)) {
      cache.set(needle, null);
      return null;
    }
    const hit: GeocodeHit = {
      lat,
      lng,
      displayName: row?.display_name ?? needle,
    };
    cache.set(needle, hit);
    return hit;
  } catch {
    cache.set(needle, null);
    return null;
  }
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const radius = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Replace obviously broken coordinates with a Nominatim result, but never
 * "correct" a model coordinate by more than `maxShiftKm` — that usually means
 * the geocoder matched a same-named place in another country.
 */
export async function calibrateAtomCoords<T extends DestinationAtom>(
  atoms: T[],
  options: { maxLookups?: number; maxShiftKm?: number } = {},
): Promise<{ atoms: T[]; geocoded: number }> {
  const maxLookups = options.maxLookups ?? 3;
  const maxShiftKm = options.maxShiftKm ?? 120;
  let lookups = 0;
  let geocoded = 0;
  const next: T[] = [];

  for (const atom of atoms) {
    if (lookups >= maxLookups) {
      next.push(atom);
      continue;
    }
    if (usableCoords(atom.lat, atom.lng)) {
      next.push(atom);
      continue;
    }
    lookups += 1;
    const hit = await geocodePlace(
      [atom.name, atom.city, atom.country].filter(Boolean).join(", "),
    );
    if (!hit) {
      next.push(atom);
      continue;
    }
    const shift = haversineKm(
      { lat: atom.lat, lng: atom.lng },
      { lat: hit.lat, lng: hit.lng },
    );
    if (shift > maxShiftKm) {
      next.push(atom);
      continue;
    }
    geocoded += 1;
    next.push({ ...atom, lat: hit.lat, lng: hit.lng });
  }

  return { atoms: next, geocoded };
}

export function geocodeAvailable() {
  return process.env.NOMINATIM_DISABLED !== "1";
}

/**
 * Multi-result Nominatim search used by the hotel slot. Bounded to 2s and
 * silently degrades to the built-in hotel library on failure.
 */
export async function searchPlaceList(
  query: string,
  limit = 6,
  near?: { lat: number; lng: number },
): Promise<GeocodeHit[]> {
  const needle = query.trim();
  if (!needle || process.env.NOMINATIM_DISABLED === "1") return [];
  const wait = 1000 - (Date.now() - lastRequestAt);
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
  try {
    const params = new URLSearchParams({
      q: needle,
      format: "jsonv2",
      limit: String(Math.min(Math.max(limit, 1), 8)),
      addressdetails: "1",
      "accept-language": "zh-CN,zh,en",
    });
    if (near) {
      const delta = 1.2;
      params.set(
        "viewbox",
        `${near.lng - delta},${near.lat + delta},${near.lng + delta},${near.lat - delta}`,
      );
      params.set("bounded", "0");
    }
    const response = await fetch(`${ENDPOINT}?${params.toString()}`, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(2200),
    });
    if (!response.ok) return [];
    const rows = (await response.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      name?: string;
    }>;
    return rows.flatMap((row) => {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!usableCoords(lat, lng)) return [];
      const displayName = row.display_name ?? needle;
      return [
        {
          lat,
          lng,
          displayName,
          name: row.name?.trim() || displayName.split(",")[0]?.trim() || needle,
        } as GeocodeHit & { name: string },
      ];
    });
  } catch {
    return [];
  }
}
