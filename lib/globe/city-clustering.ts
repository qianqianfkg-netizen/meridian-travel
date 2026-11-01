import Supercluster, {
  type ClusterFeature,
  type PointFeature,
} from "supercluster";
import type { PhotoRecord } from "@/types/schema";
import type {
  AlbumBucket,
  GlobeMarker,
  ResolvedPlace,
  SpatialCluster,
} from "@/types/globe";
import {
  distanceKm,
  formatOfflineRegion,
  lookupOfflinePlace,
} from "@/lib/globe/offline-places";

/** Below this zoom the globe shows merged cards; at/above it, districts split. */
export const SPLIT_ZOOM = 4.5;
/** ~13 km at the equator — one online geocode per coarse cell at most. */
export const SPATIAL_CELL_DEG = 0.12;
const ONLINE_CONCURRENCY = 3;
const GEOCODE_TIMEOUT_MS = 2_000;

/**
 * Reverse-geocoding label language. Defaults to English so cards read like a
 * Monocle caption ("Sarajevo · Stari Grad", "Bosnia and Herzegovina"). The UI
 * can switch to simplified Chinese; BigDataCloud is skipped in that mode
 * because it mixes in Traditional/region-specific translations.
 */
export type PlaceLanguage = "en" | "zh-CN";
let placeLanguage: PlaceLanguage = "en";

export function setPlaceLanguage(language: PlaceLanguage): void {
  if (language === placeLanguage) return;
  placeLanguage = language;
  onlineCache.clear();
}

export function getPlaceLanguage(): PlaceLanguage {
  return placeLanguage;
}

export function photoPlace(photo: PhotoRecord): ResolvedPlace | null {
  const district = photo.district?.trim() || photo.admin?.trim();
  if (photo.city?.trim() && district && photo.country?.trim()) {
    return {
      country: photo.country.trim(),
      countryCode: photo.countryCode,
      city: photo.city.trim(),
      district,
      source: photo.geocodeSource ?? "cache",
    };
  }
  return lookupOfflinePlace(photo.lat, photo.lng);
}

/** Stage 1 — collapse thousands of coordinates into ~13 km grid cells. */
export function spatialPrecluster(photos: PhotoRecord[]): SpatialCluster[] {
  const cells = new Map<
    string,
    { lat: number; lng: number; photos: PhotoRecord[] }
  >();
  for (const photo of photos) {
    if (
      !Number.isFinite(photo.lat) ||
      !Number.isFinite(photo.lng) ||
      Math.abs(photo.lat) > 90 ||
      Math.abs(photo.lng) > 180
    ) {
      continue;
    }
    // Latitude-sized cells; longitude cells widen with cos(lat) so the
    // ground footprint stays roughly 12–15 km all the way to the Arctic.
    const latCell = Math.floor((photo.lat + 90) / SPATIAL_CELL_DEG);
    const lngCell = Math.floor(
      (photo.lng + 180) / (SPATIAL_CELL_DEG / Math.max(0.18, Math.cos((photo.lat * Math.PI) / 180))),
    );
    const key = `${latCell}:${lngCell}`;
    const existing = cells.get(key);
    if (existing) {
      existing.lat += photo.lat;
      existing.lng += photo.lng;
      existing.photos.push(photo);
    } else {
      cells.set(key, { lat: photo.lat, lng: photo.lng, photos: [photo] });
    }
  }

  return [...cells.entries()].map(([key, cell]) => {
    const count = cell.photos.length;
    const lat = cell.lat / count;
    const lng = cell.lng / count;
    return {
      id: `cell:${key}`,
      lat,
      lng,
      photos: cell.photos,
      place: lookupOfflinePlace(lat, lng) ?? undefined,
    } satisfies SpatialCluster;
  });
}

function isFiniteCoordinate(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

type OnlineCache = Map<string, ResolvedPlace | null>;
const onlineCache: OnlineCache = new Map();

function cacheKey(lat: number, lng: number) {
  return `${placeLanguage}:${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function cleanText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`geocode ${response.status}`);
  return response.json();
}

/** Priority 2a — BigDataCloud English reverse geocoding (skipped in zh mode). */
async function bigDataCloud(lat: number, lng: number): Promise<ResolvedPlace | null> {
  if (placeLanguage !== "en") return null;
  const data = (await fetchJson(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(
      5,
    )}&longitude=${lng.toFixed(5)}&localityLanguage=en`,
  )) as {
    city?: string;
    locality?: string;
    principalSubdivision?: string;
    countryName?: string;
    countryCode?: string;
    localityInfo?: { administrative?: Array<{ name?: string; adminLevel?: number }> };
  };
  const city = cleanText(data.city) ?? cleanText(data.locality);
  const admin = data.localityInfo?.administrative ?? [];
  const deepLocality =
    admin
      .filter((item) => (item.adminLevel ?? 0) >= 6)
      .map((item) => cleanText(item.name))
      .filter((item): item is string => Boolean(item))
      .at(-1) ?? undefined;
  const district =
    cleanText(data.locality) && data.locality !== city
      ? cleanText(data.locality)
      : deepLocality && deepLocality !== city
        ? deepLocality
        : undefined;
  const principal = cleanText(data.principalSubdivision);
  if (!city && !principal && !district) return null;
  return {
    country: cleanText(data.countryName) ?? "未知区域",
    countryCode: cleanText(data.countryCode)?.toUpperCase(),
    city: city ?? principal ?? district ?? "未知城市",
    district: district ?? (principal && principal !== city ? principal : "城区"),
    source: "online",
  };
}

/** Priority 2b — Nominatim fallback in the active label language. */
async function nominatim(lat: number, lng: number): Promise<ResolvedPlace | null> {
  const data = (await fetchJson(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(
      5,
    )}&lon=${lng.toFixed(5)}&zoom=14&addressdetails=1&accept-language=${placeLanguage}`,
  )) as { address?: Record<string, string> };
  const address = data.address ?? {};
  const city =
    cleanText(address.city) ??
    cleanText(address.town) ??
    cleanText(address.village) ??
    cleanText(address.municipality) ??
    cleanText(address.county);
  const district =
    cleanText(address.suburb) ??
    cleanText(address.neighbourhood) ??
    cleanText(address.city_district) ??
    cleanText(address.district) ??
    cleanText(address.borough);
  const country = cleanText(address.country) ?? "未知区域";
  if (!city && !district) return null;
  const resolvedCity = city ?? district ?? "未知城市";
  const state = cleanText(address.state);
  return {
    country,
    countryCode: cleanText(address.country_code)?.toUpperCase(),
    city: resolvedCity,
    district:
      district && district !== resolvedCity
        ? district
        : state && state !== resolvedCity
          ? state
          : "城区",
    source: "online",
  };
}

/**
 * Priority 2 — online lookup with a 2 s timeout per provider. Dictionary
 * hits never reach this function, and callers throttle it to 3 in flight.
 */
export async function resolveOnlinePlace(
  lat: number,
  lng: number,
): Promise<ResolvedPlace | null> {
  const key = cacheKey(lat, lng);
  if (onlineCache.has(key)) return onlineCache.get(key) ?? null;
  let resolved: ResolvedPlace | null = null;
  try {
    resolved = await bigDataCloud(lat, lng);
  } catch {
    resolved = null;
  }
  if (!resolved) {
    try {
      resolved = await nominatim(lat, lng);
    } catch {
      resolved = null;
    }
  }
  onlineCache.set(key, resolved);
  return resolved;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await task(items[index]!, index);
    }
  });
  await Promise.all(workers);
  return results;
}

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

function normalizedPlace(place: ResolvedPlace): ResolvedPlace {
  const normalized: ResolvedPlace = {
    country: place.country.trim() || "未知区域",
    countryCode: place.countryCode,
    city: place.city.trim() || "未知城市",
    district: place.district.trim() || "城区",
    source: place.source,
  };
  // In Chinese mode we intentionally stop at city level: district-level
  // machine translations like「旧格拉德」are exactly what we want to avoid.
  if (placeLanguage === "zh-CN" && normalized.district !== normalized.city) {
    normalized.district = normalized.city;
  }
  return normalized;
}

function placeKey(place: ResolvedPlace) {
  return `${place.country}|${place.city}|${place.district}`;
}

/**
 * Two-stage clustering → administrative albums.
 *
 * 1. `spatialPrecluster` collapses coordinates into ~13 km cells.
 * 2. Each *cell centre* gets at most one online reverse-geocode call. Photos
 *    that already have a district (or that hit the offline dictionary) are
 *    split into their true district albums without any extra API traffic —
 *    this is what keeps Fatih and Beyoğlu apart even though their centres are
 *    only 3 km away.
 */
export async function buildAlbumBuckets(
  input: PhotoRecord[],
  options: BuildAlbumsOptions = {},
): Promise<BuildAlbumsResult> {
  const { resolveCover, allowOnline = true, onResolved } = options;
  const spatial = spatialPrecluster(input);
  const resolvedById = new Map<string, ResolvedPlace>();
  let dictionaryHits = 0;
  let pending = 0;

  const unresolvedCells: Array<{
    cluster: SpatialCluster;
    photos: PhotoRecord[];
  }> = [];

  for (const cluster of spatial) {
    const unresolved: PhotoRecord[] = [];
    for (const photo of cluster.photos) {
      const existing = photoPlace(photo);
      if (existing) {
        resolvedById.set(photo.id, normalizedPlace(existing));
        if (existing.source !== "online") dictionaryHits += 1;
      } else {
        unresolved.push(photo);
      }
    }
    if (unresolved.length) {
      unresolvedCells.push({ cluster, photos: unresolved });
      pending += unresolved.length;
    }
  }

  let onlineCalls = 0;
  let fallbacks = 0;

  await mapWithConcurrency(unresolvedCells, ONLINE_CONCURRENCY, async ({ cluster, photos }) => {
    let place: ResolvedPlace | null = cluster.place ?? null;
    if (!place && allowOnline) {
      onlineCalls += 1;
      place = await resolveOnlinePlace(cluster.lat, cluster.lng);
    }
    if (!place) {
      fallbacks += 1;
      place = formatOfflineRegion(cluster.lat, cluster.lng);
    } else {
      place = normalizedPlace(place);
    }
    for (const photo of photos) resolvedById.set(photo.id, place);
    onResolved?.(resolvedById.size, onlineCalls);
  });

  const patched: PhotoRecord[] = input.map((photo) => {
    const place = resolvedById.get(photo.id);
    if (!place) return photo;
    const district = place.district;
    if (
      photo.city === place.city &&
      (photo.district === district || photo.admin === district) &&
      photo.country === place.country
    ) {
      return photo;
    }
    return {
      ...photo,
      country: place.country,
      countryCode: place.countryCode,
      city: place.city,
      district,
      admin: district,
      geocodeSource: place.source,
    };
  });

  const groups = new Map<string, PhotoRecord[]>();
  for (const photo of patched) {
    const place = resolvedById.get(photo.id);
    if (!place) continue;
    const key = placeKey(place);
    const group = groups.get(key);
    if (group) group.push(photo);
    else groups.set(key, [photo]);
  }

  const buckets: AlbumBucket[] = [...groups.entries()].map(([key, photos]) => {
    const sorted = [...photos].sort((a, b) => {
      const aTime = a.takenAt ? Date.parse(a.takenAt) : Number.POSITIVE_INFINITY;
      const bTime = b.takenAt ? Date.parse(b.takenAt) : Number.POSITIVE_INFINITY;
      if (aTime !== bTime) return aTime - bTime;
      return a.fileName.localeCompare(b.fileName);
    });
    const first = sorted[0]!;
    const place = resolvedById.get(first.id)!;
    const coverPhoto =
      sorted.find((photo) => Boolean(resolveCover?.(photo))) ?? sorted[0];
    const cover = coverPhoto
      ? resolveCover?.(coverPhoto) ?? coverPhoto.remoteSrc
      : undefined;
    const lat = sorted.reduce((sum, photo) => sum + photo.lat, 0) / sorted.length;
    const lng = sorted.reduce((sum, photo) => sum + photo.lng, 0) / sorted.length;
    const places = [...new Set(sorted.map((photo) => photo.place?.trim()).filter((value): value is string => Boolean(value)))];
    const dates = sorted
      .map((photo) => photo.takenAt)
      .filter((value): value is string => Boolean(value))
      .sort();
    const label =
      place.city === place.district
        ? place.city
        : `${place.city} · ${place.district}`;
    return {
      id: key,
      key,
      country: place.country,
      countryCode: place.countryCode,
      city: place.city,
      district: place.district,
      label,
      sublabel: `${place.country} · ${sorted.length} 张`,
      lat,
      lng,
      photos: sorted,
      count: sorted.length,
      cover,
      dateFrom: dates[0],
      dateTo: dates[dates.length - 1],
      places,
      geocodeSource: place.source,
    } satisfies AlbumBucket;
  });

  buckets.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return { buckets, photos: patched, onlineCalls, dictionaryHits, fallbacks };
}

/* ------------------------------------------------------------------ */
/* Supercluster index — zoom-driven merge / split on the globe         */
/* ------------------------------------------------------------------ */

type AlbumPointProps = {
  bucketId: string;
  country: string;
  regions: number;
  photoCount: number;
  cover?: string;
  minLat: number;
  maxLat: number;
  [key: string]: unknown;
};

type AlbumClusterProps = {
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

export function createClusterIndex(
  buckets: AlbumBucket[],
): ClusterIndexApi {
  const byId = new Map(buckets.map((bucket) => [bucket.id, bucket]));
  const features: Array<PointFeature<AlbumPointProps>> = buckets.map((bucket) => ({
    type: "Feature",
    properties: {
      bucketId: bucket.id,
      country: bucket.country,
      regions: 1,
      photoCount: bucket.count,
      cover: bucket.cover,
      minLat: bucket.lat,
      maxLat: bucket.lat,
    },
    geometry: { type: "Point", coordinates: [bucket.lng, bucket.lat] },
  }));

  const index = new Supercluster<AlbumPointProps, AlbumClusterProps>({
    radius: 72,
    // Supercluster allocates one tree per integer zoom level.
    maxZoom: 5,
    minPoints: 2,
    extent: 512,
    map: (props) => ({
      regions: 1,
      photoCount: props.photoCount,
      countries: [props.country],
      cover: props.cover,
      minLat: props.minLat,
      maxLat: props.maxLat,
    }),
    reduce: (accumulated, props) => {
      accumulated.regions += props.regions;
      accumulated.photoCount += props.photoCount;
      // Never mutate the shared nested array: Supercluster shallow-clones
      // cluster properties, and an in-place push would leak countries
      // between unrelated clusters.
      accumulated.countries = [
        ...new Set([...accumulated.countries, ...props.countries]),
      ];
      if (!accumulated.cover) accumulated.cover = props.cover;
      accumulated.minLat = Math.min(accumulated.minLat, props.minLat);
      accumulated.maxLat = Math.max(accumulated.maxLat, props.maxLat);
    },
  });
  index.load(features);

  function clusterTitle(props: AlbumClusterProps): string {
    const countries = props.countries;
    if (countries.length === 1 && countries[0] === "俄罗斯" && props.minLat > 64) {
      return `俄罗斯北极圈 · ${props.regions} 个区域`;
    }
    if (countries.length === 1) {
      return `${countries[0]} · ${props.regions} 个区域`;
    }
    return `${countries.length} 国 · ${props.regions} 个区域`;
  }

  return {
    getMarkers(zoom: number): GlobeMarker[] {
      if (!features.length) return [];
      const safeZoom = Math.max(0, Math.min(zoom, 24));
      // Hard switch at 4.5: below it, clusters; at/above it, album leaves.
      const clusterZoom =
        safeZoom >= SPLIT_ZOOM ? index.options.maxZoom + 1 : safeZoom;
      const raw = index.getClusters([-180, -85, 180, 85], clusterZoom);
      const markers: GlobeMarker[] = [];
      for (const feature of raw) {
        const [lng, lat] = feature.geometry.coordinates as [number, number];
        if ("cluster" in feature.properties && feature.properties.cluster) {
          const cluster = feature as ClusterFeature<AlbumClusterProps>;
          const props = cluster.properties;
          const clusterId = props.cluster_id;
          markers.push({
            kind: "cluster",
            id: `cluster-${clusterId}`,
            lat,
            lng,
            title: clusterTitle(props),
            sublabel: `${props.photoCount} 张照片`,
            count: props.photoCount,
            regions: props.regions,
            countries: props.countries,
            cover: props.cover,
            expansionZoom: Math.min(
              index.getClusterExpansionZoom(clusterId),
              7.4,
            ),
          });
        } else {
          const bucket = byId.get(
            (feature.properties as AlbumPointProps).bucketId,
          );
          if (!bucket) continue;
          markers.push({
            kind: "album",
            id: bucket.id,
            lat,
            lng,
            bucket,
          });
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
  const districts = new Set<string>();
  const dates: string[] = [];
  for (const photo of photos) {
    if (photo.country) countries.add(photo.country);
    if (photo.city) cities.add(photo.city);
    const district = photo.district ?? photo.admin;
    if (photo.city && district) districts.add(`${photo.city}|${district}`);
    if (photo.takenAt) dates.push(photo.takenAt);
  }
  dates.sort();
  return {
    photos: photos.length,
    countries: countries.size,
    cities: cities.size,
    districts: districts.size,
    from: dates[0],
    to: dates[dates.length - 1],
  };
}

export function nearbyBucket(
  buckets: AlbumBucket[],
  lat: number,
  lng: number,
  limit = 4,
): AlbumBucket[] {
  return [...buckets]
    .filter((bucket) => isFiniteCoordinate(bucket.lat, bucket.lng))
    .sort(
      (a, b) =>
        distanceKm(lat, lng, a.lat, a.lng) -
        distanceKm(lat, lng, b.lat, b.lng),
    )
    .slice(0, limit);
}
