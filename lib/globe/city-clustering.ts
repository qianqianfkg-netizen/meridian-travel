import Supercluster, {
  type ClusterFeature,
  type PointFeature,
} from "supercluster";
import type { PhotoRecord } from "@/types/schema";
import type { AlbumBucket, GlobeMarker, ResolvedPlace } from "@/types/globe";
import { readCachedPlace, writeCachedPlace } from "@/lib/globe/place-cache";

/** At/above this zoom the merged city cards split into single city markers. */
export const SPLIT_ZOOM = 4.5;
/** Probe photos within this radius are assumed to be the same city. */
const SAME_CITY_KM = 25;
/** Two resolved labels within this radius merge into one city cluster. */
const CITY_MERGE_KM = 35;
/** One online probe per 8 h time window at most. */
const PROBE_HOURS = 8;
const ONLINE_TIMEOUT_MS = 4_000;
const NOMINATIM_INTERVAL_MS = 400;

export type PlaceLanguage = "en" | "zh-CN";
let placeLanguage: PlaceLanguage = "en";

export function setPlaceLanguage(language: PlaceLanguage): void {
  placeLanguage = language;
}

type CacheEntry = { place: ResolvedPlace | null; expiresAt?: number };
const memoryCache = new Map<string, CacheEntry>();
const NO_RESULT_TTL_MS = 10 * 60_000;
const MAX_RETRY_AFTER_MS = 60_000;

export function clearGeocodeMemoryCache(): void {
  memoryCache.clear();
}

function truncateCoordinates(lat: number, lng: number): { lat: number; lng: number } {
  return { lat: Math.trunc(lat * 100) / 100, lng: Math.trunc(lng * 100) / 100 };
}

function cacheKey(lat: number, lng: number): string {
  return `${placeLanguage}:${lat.toFixed(1)},${lng.toFixed(1)}`;
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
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

function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function sameCity(
  a: { city?: string; country?: string },
  b: { city?: string; country?: string },
): boolean {
  return (
    (a.city?.trim().toLowerCase() ?? "") === (b.city?.trim().toLowerCase() ?? "") &&
    (!a.country ||
      !b.country ||
      a.country.trim().toLowerCase() === b.country.trim().toLowerCase())
  );
}

class TemporaryGeocodeError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  const until = Date.parse(header);
  if (Number.isFinite(seconds)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, seconds * 1000));
  }
  if (Number.isFinite(until)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, until - Date.now()));
  }
  return undefined;
}

export function cityKeyOf(place: { city: string; country: string }): string {
  return `${place.city.trim().toLowerCase()}|${place.country.trim().toLowerCase()}`;
}

/** Coordinate caption used when the geocoder is down — never drops the GPS. */
export function coordinatePlace(lat: number, lng: number): ResolvedPlace {
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  return {
    country: "",
    city: `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`,
    district: "",
    source: "offline",
  };
}

function normalizePlace(place: ResolvedPlace): ResolvedPlace {
  return {
    country: place.country.trim(),
    countryCode: place.countryCode,
    city: place.city.trim(),
    // City-level only: district granularity is dropped on purpose.
    district: "",
    source: place.source,
  };
}

let lastNominatimAt = 0;

async function throttleNominatim(): Promise<void> {
  const wait = NOMINATIM_INTERVAL_MS - (Date.now() - lastNominatimAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastNominatimAt = Date.now();
}

async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(ONLINE_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    throw new TemporaryGeocodeError(
      error instanceof Error ? error.message : "network error",
    );
  }
  if (response.status === 429) {
    throw new TemporaryGeocodeError(
      `geocode ${response.status}`,
      retryAfterMs(response.headers.get("Retry-After")),
    );
  }
  if (response.status >= 500) {
    throw new TemporaryGeocodeError(`geocode ${response.status}`);
  }
  if (!response.ok) throw new Error(`geocode ${response.status}`);
  return response.json();
}

async function bigDataCloud(
  lat: number,
  lng: number,
): Promise<ResolvedPlace | null> {
  if (placeLanguage !== "en") return null;
  const query = truncateCoordinates(lat, lng);
  const data = (await fetchJson(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${query.lat}&longitude=${query.lng}&localityLanguage=en`,
  )) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryName?: string;
    countryCode?: string;
  };
  const city = clean(data.city) ?? clean(data.locality);
  const country = clean(data.countryName);
  if (!city || !country) return null;
  return {
    country,
    countryCode: clean(data.countryCode)?.toUpperCase(),
    city,
    district: "",
    source: "online",
  };
}

async function nominatim(
  lat: number,
  lng: number,
): Promise<ResolvedPlace | null> {
  await throttleNominatim();
  const query = truncateCoordinates(lat, lng);
  const data = (await fetchJson(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${query.lat}&lon=${query.lng}&zoom=10&addressdetails=1&accept-language=${placeLanguage}`,
  )) as { address?: Record<string, string> };
  const address = data.address ?? {};
  const city =
    clean(address.city) ??
    clean(address.town) ??
    clean(address.village) ??
    clean(address.municipality) ??
    clean(address.county);
  const country = clean(address.country);
  if (!city || !country) return null;
  return {
    country,
    countryCode: clean(address.country_code)?.toUpperCase(),
    city,
    district: "",
    source: "online",
  };
}

export type BuildStats = {
  onlineCalls: number;
  dictionaryHits: number;
  fallbacks: number;
};

async function geocodeCity(
  lat: number,
  lng: number,
  allowOnline: boolean,
  stats: BuildStats,
): Promise<ResolvedPlace> {
  const key = cacheKey(lat, lng);
  const cached = memoryCache.get(key);
  if (cached) {
    if (cached.expiresAt === undefined || cached.expiresAt > Date.now()) {
      return cached.place ?? coordinatePlace(lat, lng);
    }
    memoryCache.delete(key);
  }

  const query = truncateCoordinates(lat, lng);
  const persisted = await readCachedPlace(placeLanguage, query.lat, query.lng);
  if (persisted) {
    memoryCache.set(key, { place: persisted });
    return persisted;
  }

  let temporaryFailure: TemporaryGeocodeError | undefined;
  if (allowOnline) {
    stats.onlineCalls += 1;
    for (const provider of [bigDataCloud, nominatim]) {
      try {
        const place = await provider(query.lat, query.lng);
        if (place) {
          const normalized = normalizePlace(place);
          memoryCache.set(key, { place: normalized });
          void writeCachedPlace(placeLanguage, query.lat, query.lng, normalized);
          return normalized;
        }
      } catch (error) {
        if (error instanceof TemporaryGeocodeError) {
          temporaryFailure ??= error;
          if (error.retryAfterMs) {
            memoryCache.set(key, {
              place: null,
              expiresAt: Date.now() + error.retryAfterMs,
            });
          }
        }
      }
    }
  }

  // Decoupled fallback: the photo still has GPS, it just gets a coordinate
  // caption. A genuine no-result gets a short TTL; 429/timeout/network failures
  // stay retryable on the next rebuild.
  if (!temporaryFailure) {
    memoryCache.set(key, { place: null, expiresAt: Date.now() + NO_RESULT_TTL_MS });
  }
  stats.fallbacks += 1;
  return coordinatePlace(lat, lng);
}

export function photoPlace(photo: PhotoRecord): ResolvedPlace | null {
  const city = photo.city?.trim();
  if (!city) return null;
  return {
    country: photo.country?.trim() ?? "",
    countryCode: photo.countryCode,
    city,
    district: "",
    source: photo.geocodeSource ?? "cache",
  };
}

function timeOf(photo: { takenAt?: string }): number {
  const value = photo.takenAt ? Date.parse(photo.takenAt) : NaN;
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function coordinateLabel(city: string | undefined): boolean {
  return /^-?\d+(?:\.\d+)?°[NS],\s*-?\d+(?:\.\d+)?°[EW]$/.test(
    city?.trim() ?? "",
  );
}

function isManualPlacement(photo: { placement?: string }): boolean {
  return photo.placement === "manual" || photo.placement === "time-cluster";
}

function namedCandidate(place: {
  city?: string;
  source?: string;
}): boolean {
  return Boolean(place.city?.trim()) && place.source !== "offline";
}

function isPhysicalGps(photo: {
  lat: number;
  lng: number;
  placement?: string;
}): boolean {
  return (
    Number.isFinite(photo.lat) &&
    Number.isFinite(photo.lng) &&
    photo.placement !== "auto-day" &&
    photo.placement !== "time-cluster"
  );
}

function centroidOf(photos: PhotoRecord[]): { lat: number; lng: number } {
  if (!photos.length) return { lat: 0, lng: 0 };
  let sin = 0;
  let cos = 0;
  for (const photo of photos) {
    const radians = (photo.lng * Math.PI) / 180;
    sin += Math.sin(radians);
    cos += Math.cos(radians);
  }
  if (Math.hypot(sin, cos) < 1e-12) {
    return { lat: photos[0]!.lat, lng: photos[0]!.lng };
  }
  const lat = photos.reduce((sum, photo) => sum + photo.lat, 0) / photos.length;
  let lng = (Math.atan2(sin, cos) * 180) / Math.PI;
  if (lng < -180) lng += 360;
  if (lng > 180) lng -= 360;
  return { lat, lng };
}

/**
 * Binary-search city assignment over time-sorted GPS photos.
 * Zero requests when a probe stays in one city (<=25 km) or both endpoints
 * hash to the same city; only real city changes trigger a midpoint probe.
 */
async function assignCities(
  photos: PhotoRecord[],
  allowOnline: boolean,
  stats: BuildStats,
): Promise<Map<string, ResolvedPlace>> {
  const anchors = photos
    .filter(
      (photo) =>
        Number.isFinite(photo.lat) &&
        Number.isFinite(photo.lng) &&
        Math.abs(photo.lat) <= 90 &&
        Math.abs(photo.lng) <= 180,
    )
    .sort((a, b) => timeOf(a) - timeOf(b));
  const places = new Map<string, ResolvedPlace>();
  if (!anchors.length) return places;

  const resolved = new Map<number, Promise<ResolvedPlace>>();
  function resolveIndex(index: number): Promise<ResolvedPlace> {
    const existing = resolved.get(index);
    if (existing) return existing;
    const photo = anchors[index]!;
    const known = photoPlace(photo);
    const promise = known
      ? Promise.resolve(known)
      : geocodeCity(photo.lat, photo.lng, allowOnline, stats);
    resolved.set(index, promise);
    return promise;
  }

  function fill(lo: number, hi: number, place: ResolvedPlace) {
    for (let index = lo; index <= hi; index += 1) {
      const anchor = anchors[index]!;
      if (!isManualPlacement(anchor)) places.set(anchor.id, place);
    }
  }

  async function propagate(
    lo: number,
    hi: number,
    placeLo: ResolvedPlace,
  ): Promise<void> {
    if (lo >= hi) {
      const anchor = anchors[hi]!;
      if (!isManualPlacement(anchor)) places.set(anchor.id, placeLo);
      return;
    }
    const physical = anchors
      .slice(lo, hi + 1)
      .filter((photo) => isPhysicalGps(photo));
    const probePoints = physical.length
      ? physical.length <= 4
        ? physical
        : [0, 0.25, 0.5, 0.75, 1].map(
            (fraction) => physical[Math.round(fraction * (physical.length - 1))]!,
          )
      : [];
    let maxOffsetKm = 0;
    for (let index = 1; index < probePoints.length; index += 1) {
      maxOffsetKm = Math.max(
        maxOffsetKm,
        haversineKm(probePoints[0]!, probePoints[index]!),
      );
    }
    const endpointDistance = haversineKm(anchors[lo]!, anchors[hi]!);
    const placeHi =
      maxOffsetKm <= SAME_CITY_KM && endpointDistance <= SAME_CITY_KM
        ? placeLo
        : await resolveIndex(hi);
    const sameShortCity =
      sameCity(placeLo, placeHi) &&
      endpointDistance <= CITY_MERGE_KM &&
      maxOffsetKm <= SAME_CITY_KM;
    if (maxOffsetKm <= SAME_CITY_KM && endpointDistance <= SAME_CITY_KM && sameShortCity) {
      fill(lo, hi, placeLo);
      return;
    }
    if (hi - lo <= 1) {
      if (!isManualPlacement(anchors[lo]!)) places.set(anchors[lo]!.id, placeLo);
      if (!isManualPlacement(anchors[hi]!)) places.set(anchors[hi]!.id, placeHi);
      return;
    }
    const mid = Math.floor((lo + hi) / 2);
    const placeMid = await resolveIndex(mid);
    if (!isManualPlacement(anchors[mid]!)) {
      places.set(anchors[mid]!.id, placeMid);
    }
    await propagate(lo, mid, placeLo);
    await propagate(mid, hi, placeMid);
  }

  let start = 0;
  while (start < anchors.length) {
    let end = start;
    const startTime = timeOf(anchors[start]!);
    while (
      end + 1 < anchors.length &&
      timeOf(anchors[end + 1]!) - startTime <= PROBE_HOURS * 3600_000
    ) {
      end += 1;
    }
    const placeStart = await resolveIndex(start);
    if (!isManualPlacement(anchors[start]!)) {
      places.set(anchors[start]!.id, placeStart);
    }
    if (end > start) {
      const segment = anchors.slice(start, end + 1);
      const segmentPhysical = segment.filter((photo) => isPhysicalGps(photo));
      const segmentPoints = segmentPhysical.length
        ? segmentPhysical.length <= 4
          ? segmentPhysical
          : [0, 0.25, 0.5, 0.75, 1].map(
              (fraction) =>
                segmentPhysical[
                  Math.round(fraction * (segmentPhysical.length - 1))
                ]!,
            )
        : [];
      const maxSegmentOffsetKm = segmentPoints.reduce(
        (max, point) => Math.max(max, haversineKm(anchors[start]!, point)),
        0,
      );
      if (maxSegmentOffsetKm > SAME_CITY_KM) {
        for (let index = start; index <= end; index += 1) {
          const anchor = anchors[index]!;
          if (isManualPlacement(anchor)) continue;
          places.set(anchor.id, await resolveIndex(index));
        }
      } else {
        await propagate(start, end, placeStart);
      }
    }
    start = end + 1;
  }
  return places;
}

/* ------------------------------------------------------------------ */
/* Pending (GPS-less) time-cluster placement                           */
/* ------------------------------------------------------------------ */

export type PendingLike = {
  fingerprint: string;
  fileName: string;
  takenAt?: string;
  camera?: string;
  width?: number;
  height?: number;
};

export type PendingPlacement = {
  fingerprint: string;
  lat: number;
  lng: number;
  city: string;
  country: string;
  placement: "auto-day" | "time-cluster";
};

export type UnplacedCluster = {
  id: string;
  label: string;
  from?: string;
  to?: string;
  photos: PendingLike[];
};

function pendingTime(record: PendingLike): number {
  if (!record.takenAt) return NaN;
  const value = Date.parse(record.takenAt);
  return Number.isFinite(value) ? value : NaN;
}

/**
 * 1. sandwiched by two same-city anchors within 24 h;
 * 2. otherwise within ±4 h of the nearest anchor;
 * 3. otherwise grouped into unassigned time clusters for manual placement.
 */
export function planPendingPlacement(
  located: PhotoRecord[],
  pending: PendingLike[],
): { placed: PendingPlacement[]; clusters: UnplacedCluster[] } {
  if (!pending.length) return { placed: [], clusters: [] };
  const anchors = located
    .filter((photo) => Boolean(photoPlace(photo)) && !photo.demo)
    .sort((a, b) => timeOf(a) - timeOf(b));
  const placed: PendingPlacement[] = [];
  const remaining: Array<{ record: PendingLike; time: number }> = [];
  // Anchors are sorted by time, so the neighbours of a pending record are the
  // two around its insertion point — binary search instead of rescanning.
  const anchorTimes = anchors.map((anchor) => timeOf(anchor));

  for (const record of pending) {
    const time = pendingTime(record);
    if (!Number.isFinite(time)) {
      remaining.push({ record, time: Number.POSITIVE_INFINITY });
      continue;
    }
    // First index whose time is strictly greater than `time`.
    let low = 0;
    let high = anchorTimes.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (anchorTimes[mid]! <= time) low = mid + 1;
      else high = mid;
    }
    const prev = low > 0 ? anchors[low - 1] : undefined;
    const next = low < anchors.length ? anchors[low] : undefined;
    const prevPlace = prev ? photoPlace(prev) : null;
    const nextPlace = next ? photoPlace(next) : null;

    if (
      prev &&
      next &&
      prevPlace &&
      nextPlace &&
      sameCity(prevPlace, nextPlace) &&
      timeOf(next) - timeOf(prev) <= 24 * 3600_000
    ) {
      placed.push({
        fingerprint: record.fingerprint,
        lat: prev.lat,
        lng: prev.lng,
        city: prevPlace.city,
        country: prevPlace.country,
        placement: "auto-day",
      });
      continue;
    }

    const candidates: Array<{ anchor: PhotoRecord; delta: number }> = [];
    if (prev) candidates.push({ anchor: prev, delta: Math.abs(time - timeOf(prev)) });
    if (next) candidates.push({ anchor: next, delta: Math.abs(timeOf(next) - time) });
    candidates.sort((a, b) => a.delta - b.delta);
    const nearest = candidates[0];
    if (nearest && nearest.delta <= 4 * 3600_000) {
      const place = photoPlace(nearest.anchor);
      if (place) {
        placed.push({
          fingerprint: record.fingerprint,
          lat: nearest.anchor.lat,
          lng: nearest.anchor.lng,
          city: place.city,
          country: place.country,
          placement: "auto-day",
        });
        continue;
      }
    }
    remaining.push({ record, time });
  }

  remaining.sort((a, b) => a.time - b.time);
  const clusters: UnplacedCluster[] = [];
  let current: Array<{ record: PendingLike; time: number }> = [];
  function flush() {
    if (!current.length) return;
    const first = current[0]!.record;
    const last = current[current.length - 1]!.record;
    const from = first.takenAt?.slice(0, 10);
    const to = last.takenAt?.slice(0, 10);
    clusters.push({
      id: `unplaced:${first.fingerprint}`,
      label:
        !from || from === to
          ? `${from ?? "未知日期"} 拍摄簇 · ${current.length} 张`
          : `${from} – ${to} 拍摄簇 · ${current.length} 张`,
      from,
      to,
      photos: current.map((entry) => entry.record),
    });
    current = [];
  }
  for (const entry of remaining) {
    if (!current.length) {
      current.push(entry);
      continue;
    }
    const previous = current[current.length - 1]!;
    const sameDay =
      Number.isFinite(entry.time) &&
      Number.isFinite(previous.time) &&
      new Date(entry.time).toDateString() ===
        new Date(previous.time).toDateString();
    const gap =
      Number.isFinite(entry.time) && Number.isFinite(previous.time)
        ? entry.time - previous.time
        : Number.POSITIVE_INFINITY;
    if (sameDay && gap <= 6 * 3600_000) current.push(entry);
    else {
      flush();
      current.push(entry);
    }
  }
  flush();
  return { placed, clusters };
}

/* ------------------------------------------------------------------ */
/* City albums                                                         */
/* ------------------------------------------------------------------ */

export type BuildAlbumsOptions = {
  resolveCover?: (photo: PhotoRecord) => string | undefined;
  allowOnline?: boolean;
  onResolved?: (resolvedCount: number, onlineCalls: number) => void;
};

export type BuildAlbumsResult = {
  buckets: AlbumBucket[];
  photos: PhotoRecord[];
  onlineCalls: number;
  dictionaryHits: number;
  fallbacks: number;
};

export async function buildAlbumBuckets(
  input: PhotoRecord[],
  options: BuildAlbumsOptions = {},
): Promise<BuildAlbumsResult> {
  const { resolveCover, allowOnline = true, onResolved } = options;
  const stats: BuildStats = { onlineCalls: 0, dictionaryHits: 0, fallbacks: 0 };
  let dictionaryHits = 0;

  const located = input.filter(
    (photo) =>
      Number.isFinite(photo.lat) &&
      Number.isFinite(photo.lng) &&
      Math.abs(photo.lat) <= 90 &&
      Math.abs(photo.lng) <= 180,
  );
  for (const photo of located) {
    if (photoPlace(photo)) dictionaryHits += 1;
  }

  const places = await assignCities(located, allowOnline, stats);
  const patched = located.map((photo) => {
    const place =
      places.get(photo.id) ??
      photoPlace(photo) ??
      coordinatePlace(photo.lat, photo.lng);
    return {
      ...photo,
      country: place.country,
      countryCode: place.countryCode,
      city: place.city,
      district: undefined,
      admin: undefined,
      geocodeSource: place.source,
    } satisfies PhotoRecord;
  });
  patched.sort((a, b) => timeOf(a) - timeOf(b));

  type CityGroup = {
    city: string;
    country: string;
    countryCode?: string;
    source: ResolvedPlace["source"];
    photos: PhotoRecord[];
    /** Insertion index, used to reproduce the original first-match-wins scan. */
    at: number;
  };
  const groups: CityGroup[] = [];
  // The reference behaviour scans every group in insertion order and takes the
  // first hit, checking the exact city key before the distance gate. Two indexes
  // reproduce that in O(1)/O(log-less) without the O(n²) scan:
  //   - `firstByKey`: earliest group per normalised city key, of either kind —
  //     a named place and a coordinate fallback can legitimately share a key.
  //   - `proximable`: groups a coordinate-only place may merge into by distance,
  //     in insertion order.
  const firstByKey = new Map<string, CityGroup>();
  const proximable: CityGroup[] = [];
  for (const photo of patched) {
    const place =
      places.get(photo.id) ??
      photoPlace(photo) ??
      coordinatePlace(photo.lat, photo.lng);
    const named = namedCandidate(place);
    const key = cityKeyOf(place);
    const byKey = firstByKey.get(key);
    const byDistance =
      named || !place.city
        ? undefined
        : proximable.find((candidate) => {
            const anchor = candidate.photos[0]!;
            return haversineKm(anchor, photo) <= CITY_MERGE_KM;
          });
    const group =
      byKey && byDistance
        ? byKey.at <= byDistance.at
          ? byKey
          : byDistance
        : byKey ?? byDistance;
    if (group) {
      group.photos.push(photo);
      continue;
    }
    const created: CityGroup = {
      city: place.city,
      country: place.country,
      countryCode: place.countryCode,
      source: place.source,
      photos: [photo],
      at: groups.length,
    };
    groups.push(created);
    if (!firstByKey.has(key)) firstByKey.set(key, created);
    if (!(named && !coordinateLabel(place.city))) proximable.push(created);
  }

  const buckets: AlbumBucket[] = groups.map((group) => {
    const photos = [...group.photos].sort((a, b) => timeOf(a) - timeOf(b));
    const coverPhoto =
      photos.find((photo) => Boolean(resolveCover?.(photo))) ?? photos[0];
    const cover = coverPhoto
      ? resolveCover?.(coverPhoto) ?? coverPhoto.remoteSrc
      : undefined;
    const dates = photos
      .map((photo) => photo.takenAt)
      .filter((value): value is string => Boolean(value))
      .sort();
    const places = [
      ...new Set(
        photos
          .map((photo) => photo.place?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const key = cityKeyOf(group);
    const physical = photos.filter(isPhysicalGps);
    const rawCenter = centroidOf(physical.length ? physical : photos);
    const center = truncateCoordinates(rawCenter.lat, rawCenter.lng);
    return {
      id: `city:${key}`,
      key,
      country: group.country,
      countryCode: group.countryCode,
      city: group.city,
      district: "",
      label: group.city,
      sublabel: `${group.country || "未知区域"} · ${photos.length} 张`,
      lat: center.lat,
      lng: center.lng,
      photos,
      count: photos.length,
      cover,
      dateFrom: dates[0],
      dateTo: dates[dates.length - 1],
      places,
      geocodeSource: group.source,
    };
  });
  buckets.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  stats.dictionaryHits = dictionaryHits;
  onResolved?.(patched.length, stats.onlineCalls);
  return {
    buckets,
    photos: patched,
    onlineCalls: stats.onlineCalls,
    dictionaryHits,
    fallbacks: stats.fallbacks,
  };
}

/* ------------------------------------------------------------------ */
/* Supercluster markers                                                */
/* ------------------------------------------------------------------ */

type AlbumPointProps = {
  bucketId: string;
  country: string;
  photoCount: number;
  cover?: string;
  minLat: number;
  maxLat: number;
};

type AlbumClusterProps = {
  cluster: true;
  cluster_id: number;
  point_count: number;
  regions: number;
  photoCount: number;
  countries: string[];
  cover?: string;
  minLat: number;
  maxLat: number;
  [key: string]: unknown;
};

export type ClusterIndexApi = {
  getMarkers: (zoom: number) => GlobeMarker[];
};

function clusterTitle(props: AlbumClusterProps): string {
  const countries = props.countries.filter(Boolean);
  if (countries.length === 1) {
    return `${countries[0]} · ${props.regions} 个城市`;
  }
  return `${Math.max(countries.length, 1)} 国 · ${props.regions} 个城市`;
}

export function createClusterIndex(
  buckets: AlbumBucket[],
): ClusterIndexApi {
  const byId = new Map(buckets.map((bucket) => [bucket.id, bucket]));
  const features: Array<PointFeature<AlbumPointProps>> = buckets.map((bucket) => ({
    type: "Feature",
    properties: {
      bucketId: bucket.id,
      country: bucket.country,
      photoCount: bucket.count,
      cover: bucket.cover,
      minLat: bucket.lat,
      maxLat: bucket.lat,
    },
    geometry: { type: "Point", coordinates: [bucket.lng, bucket.lat] },
  }));

  const index = new Supercluster<AlbumPointProps, AlbumClusterProps>({
    radius: 72,
    maxZoom: 5,
    minPoints: 2,
    extent: 512,
    map: (props) =>
      ({
        regions: 1,
        photoCount: props.photoCount,
        countries: [props.country],
        cover: props.cover,
        minLat: props.minLat,
        maxLat: props.maxLat,
      }) as unknown as AlbumClusterProps,
    reduce: (accumulated, props) => {
      accumulated.regions += props.regions;
      accumulated.photoCount += props.photoCount;
      accumulated.countries = [
        ...new Set([...accumulated.countries, ...props.countries]),
      ];
      if (!accumulated.cover) accumulated.cover = props.cover;
      accumulated.minLat = Math.min(accumulated.minLat, props.minLat);
      accumulated.maxLat = Math.max(accumulated.maxLat, props.maxLat);
    },
  });
  index.load(features);

  return {
    getMarkers(zoom: number): GlobeMarker[] {
      if (!features.length) return [];
      const safeZoom = Math.max(0, Math.min(zoom, 24));
      const clusterZoom =
        safeZoom >= SPLIT_ZOOM ? index.options.maxZoom + 1 : safeZoom;
      const raw = index.getClusters([-180, -85, 180, 85], clusterZoom);
      const markers: GlobeMarker[] = [];
      for (const feature of raw) {
        const [lng, lat] = feature.geometry.coordinates as [number, number];
        if ("cluster" in feature.properties && feature.properties.cluster) {
          const cluster = feature as ClusterFeature<AlbumClusterProps>;
          const props = cluster.properties;
          markers.push({
            kind: "cluster",
            id: `cluster-${props.cluster_id}`,
            lat,
            lng,
            title: clusterTitle(props),
            sublabel: `${props.photoCount} 张照片`,
            count: props.photoCount,
            regions: props.regions,
            countries: props.countries,
            cover: props.cover,
            expansionZoom: Math.min(
              index.getClusterExpansionZoom(props.cluster_id),
              7.4,
            ),
          });
        } else {
          const bucket = byId.get(
            (feature.properties as AlbumPointProps).bucketId,
          );
          if (!bucket) continue;
          markers.push({ kind: "album", id: bucket.id, lat, lng, bucket });
        }
      }
      return markers;
    },
  };
}

export type AlbumStats = {
  photos: number;
  countries: number;
  cities: number;
  districts: number;
  from?: string;
  to?: string;
};

export function albumStats(photos: PhotoRecord[]): AlbumStats {
  const countries = new Set<string>();
  const cities = new Set<string>();
  const dates: string[] = [];
  for (const photo of photos) {
    if (photo.country) countries.add(photo.country);
    if (photo.city) cities.add(photo.city);
    if (photo.takenAt) dates.push(photo.takenAt);
  }
  dates.sort();
  return {
    photos: photos.length,
    countries: countries.size,
    cities: cities.size,
    districts: 0,
    from: dates[0],
    to: dates[dates.length - 1],
  };
}
