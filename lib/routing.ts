import type {
  Coordinates,
  GeoEntity,
  ItineraryItem,
  RouteLeg,
  RouteResult,
  Trip,
} from "@/types/schema";
import { RouteResultSchema } from "@/types/schema";
import { estimateMinutes, roadDistanceKm, routeStats } from "@/lib/geo";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type StopRole = "hotel-prev" | "node" | "hotel-next";

export type RouteStop = {
  key: string;
  role: StopRole;
  item: ItineraryItem;
  coordinates: Coordinates;
  title: string;
  /** Only stops owned by the day may receive day-specific drive patches. */
  owned: boolean;
};

export type DayMapKind =
  | "hotel-prev"
  | "attraction"
  | "restaurant"
  | "hotel-next"
  | "transit";

export type DayMapEntity = GeoEntity & {
  itemId: string;
  dayIndex: number;
  markerKind: DayMapKind;
  order?: number;
  timeLabel?: string;
  ratingText?: string;
  /** Short label shown next to hotel pins. */
  roleLabel?: string;
};

export type DriveLeg = {
  minutes: number;
  distanceKm: number;
  source: "osrm" | "haversine";
};

export type DayLegs = {
  hotelPrevToFirst?: DriveLeg;
  itemsToNext: Record<string, DriveLeg>;
  lastToHotelNext?: DriveLeg;
  distanceKm: number;
  durationMin: number;
  source: "osrm" | "haversine";
};

export type DayRouteBundle = {
  day: number;
  route: RouteResult | null;
  legs: DayLegs;
};

/* ------------------------------------------------------------------ */
/* Sequence builders                                                   */
/* ------------------------------------------------------------------ */

function samePoint(a?: Coordinates, b?: Coordinates) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;
}

export function previousHotelForDay(trip: Trip, day: number) {
  return (
    [...trip.items]
      .filter(
        (item) =>
          item.kind === "hotel" &&
          item.hotelStay &&
          item.hotelStay.checkInDay < day &&
          item.hotelStay.checkOutDay >= day,
      )
      .sort((a, b) => {
        const origin = (item: ItineraryItem) =>
          item.dayIndex === item.hotelStay?.checkInDay ? 0 : 1;
        return (
          (a.hotelStay?.checkInDay ?? 0) - (b.hotelStay?.checkInDay ?? 0) ||
          origin(b) - origin(a) ||
          a.sortOrder - b.sortOrder
        );
      })
      .at(-1) ?? null
  );
}

/**
 * The hotel used for the night starting on `day`.
 * A continuing stay (checked in earlier, checking out after `day`) counts too,
 * so the bottom slot can honestly show「续住」.
 */
export function tonightHotelForDay(trip: Trip, day: number) {
  const starting = [...trip.items]
    .filter(
      (item) =>
        item.kind === "hotel" &&
        item.hotelStay &&
        item.hotelStay.checkInDay === day,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .at(-1);
  if (starting) return starting;
  const continuing = [...trip.items]
    .filter(
      (item) =>
        item.kind === "hotel" &&
        item.hotelStay &&
        item.hotelStay.checkInDay < day &&
        item.hotelStay.checkOutDay > day,
    )
    .sort((a, b) => {
      // Prefer the stay row over a duplicated checkout row.
      const origin = (item: ItineraryItem) =>
        item.dayIndex === item.hotelStay?.checkInDay ? 0 : 1;
      return (
        (a.hotelStay?.checkInDay ?? 0) - (b.hotelStay?.checkInDay ?? 0) ||
        origin(b) - origin(a) ||
        a.sortOrder - b.sortOrder
      );
    });
  return continuing.at(-1) ?? null;
}

function nodeItems(trip: Trip, day: number) {
  return [...trip.items]
    .filter(
      (item) =>
        item.dayIndex === day &&
        item.kind !== "hotel" &&
        Boolean(item.geo),
    )
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime),
    );
}

/**
 * `昨夜酒店 -> 节点 1 -> 节点 2 ... -> 今夜酒店`
 * Consecutive duplicate coordinates are collapsed for routing, but kept in the
 * display sequence helpers below.
 */
export function buildRouteStops(trip: Trip, day: number): RouteStop[] {
  const stops: RouteStop[] = [];
  const previous = previousHotelForDay(trip, day);
  if (previous?.geo) {
    stops.push({
      key: `prev:${previous.id}`,
      role: "hotel-prev",
      item: previous,
      coordinates: previous.geo,
      title: previous.title,
      owned: previous.dayIndex === day,
    });
  }
  for (const item of nodeItems(trip, day)) {
    stops.push({
      key: `node:${item.id}`,
      role: "node",
      item,
      coordinates: item.geo!,
      title: item.title,
      owned: true,
    });
  }
  const tonight = tonightHotelForDay(trip, day);
  if (tonight?.geo) {
    const alreadyLast = samePoint(
      stops.at(-1)?.coordinates,
      tonight.geo,
    );
    if (!alreadyLast) {
      stops.push({
        key: `next:${tonight.id}`,
        role: "hotel-next",
        item: tonight,
        coordinates: tonight.geo,
        title: tonight.title,
        owned: tonight.dayIndex === day,
      });
    } else {
      // Same hotel as the previous stop (e.g. a single-hotel trip): still
      // expose the tonight marker, but do not create a zero-length drive leg.
      stops.push({
        key: `next:${tonight.id}`,
        role: "hotel-next",
        item: tonight,
        coordinates: tonight.geo,
        title: tonight.title,
        owned: tonight.dayIndex === day,
      });
    }
  }
  return stops;
}

/** Collapse consecutive duplicate coordinates for API/route calculations. */
export function uniquifyStops(stops: RouteStop[]): RouteStop[] {
  const unique: RouteStop[] = [];
  for (const stop of stops) {
    if (samePoint(unique.at(-1)?.coordinates, stop.coordinates)) {
      // Keep the "tonight hotel" role when the only duplicate is the hotel.
      if (stop.role === "hotel-next") unique[unique.length - 1] = stop;
      continue;
    }
    unique.push(stop);
  }
  return unique;
}

/* ------------------------------------------------------------------ */
/* Projection for the map                                              */
/* ------------------------------------------------------------------ */

function mapKindForItem(item: ItineraryItem): DayMapKind {
  if (item.kind === "meal") return "restaurant";
  if (item.kind === "transport") return "transit";
  return "attraction";
}

function baseEntity(
  item: ItineraryItem,
  trip: Trip,
): GeoEntity {
  return {
    id: item.id,
    name: item.title,
    city: trip.destination,
    country: trip.country,
    countryCode: trip.countryCode,
    category:
      item.kind === "meal"
        ? "restaurant"
        : item.kind === "transport"
          ? "transit"
          : "attraction",
    coordinates: item.geo!,
    address: item.note,
    description: item.subtitle,
    image: item.image,
    tags: [],
    source: "manual",
  };
}

/**
 * The single boundary the map consumes. Markers are intentionally typed by
 * the four visual families required by module 4, while still carrying a
 * plain `GeoEntity` so existing map code keeps working.
 */
export function projectToGeoEntities(
  trip: Trip,
  day: number | "all",
): DayMapEntity[] {
  const days = day === "all" ? trip.days.map((entry) => entry.index) : [day];
  const result: DayMapEntity[] = [];
  for (const dayIndex of days) {
    const stops = buildRouteStops(trip, dayIndex);
    let attractionOrder = 0;
    let restaurantOrder = 0;
    const seenHotel = new Set<string>();
    for (const stop of stops) {
      if (stop.role === "hotel-prev") {
        const key = `${dayIndex}:prev:${stop.item.id}`;
        if (seenHotel.has(key)) continue;
        seenHotel.add(key);
        result.push({
          ...baseEntity(stop.item, trip),
          id: `prev-${dayIndex}-${stop.item.id}`,
          itemId: stop.item.id,
          dayIndex,
          markerKind: "hotel-prev",
          category: "hotel",
          roleLabel: "昨夜起点",
          timeLabel: "check-in",
        });
        continue;
      }
      if (stop.role === "hotel-next") {
        const key = `${dayIndex}:next:${stop.item.id}`;
        if (seenHotel.has(key)) continue;
        seenHotel.add(key);
        result.push({
          ...baseEntity(stop.item, trip),
          id: `next-${dayIndex}-${stop.item.id}`,
          itemId: stop.item.id,
          dayIndex,
          markerKind: "hotel-next",
          category: "hotel",
          roleLabel: "今夜下榻",
          timeLabel: "check-in",
        });
        continue;
      }
      const kind = mapKindForItem(stop.item);
      if (kind === "transit") continue;
      const order =
        kind === "restaurant" ? ++restaurantOrder : ++attractionOrder;
      result.push({
        ...baseEntity(stop.item, trip),
        id: `${kind}-${dayIndex}-${stop.item.id}`,
        itemId: stop.item.id,
        dayIndex,
        markerKind: kind,
        order,
        timeLabel: stop.item.startTime,
        ratingText:
          stop.item.kind === "meal"
            ? trip.entities.find((entity) => entity.id === stop.item.entityId)
                ?.rating?.toFixed(1)
            : undefined,
      });
    }
  }
  // If the previous hotel and tonight hotel are the same physical point, nudge
  // the tonight pin slightly so both remain visible and clickable.
  for (const entity of result) {
    if (entity.markerKind !== "hotel-next") continue;
    const previous = result.find(
      (entry) =>
        entry.dayIndex === entity.dayIndex &&
        entry.markerKind === "hotel-prev" &&
        entry.itemId === entity.itemId,
    );
    if (previous) {
      entity.coordinates = {
        lat: entity.coordinates.lat - 0.00035,
        lng: entity.coordinates.lng + 0.00045,
      };
    }
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Route calculation                                                   */
/* ------------------------------------------------------------------ */

export function localRoute(points: Coordinates[], notice?: string): RouteResult {
  const stats = routeStats(points);
  const legs: RouteLeg[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    const km = roadDistanceKm(previous, current);
    legs.push({
      fromIndex: index - 1,
      toIndex: index,
      distanceKm: Number(km.toFixed(1)),
      durationMin: estimateMinutes(km),
      source: "haversine",
    });
  }
  return {
    distanceKm: Number(stats.distanceKm.toFixed(1)),
    durationMin: estimateMinutes(stats.distanceKm),
    geometry: {
      type: "LineString",
      coordinates: points.map((point) => [point.lng, point.lat] as [number, number]),
    },
    legs,
    source: "haversine",
    notice,
  };
}

const routeCache = new Map<string, { at: number; value: RouteResult }>();
const CACHE_TTL = 5 * 60_000;
/** Long studio sessions would otherwise grow this map without bound. */
const ROUTE_CACHE_LIMIT = 200;

function cacheRoute(key: string, value: RouteResult) {
  routeCache.delete(key);
  routeCache.set(key, { at: Date.now(), value });
  while (routeCache.size > ROUTE_CACHE_LIMIT) {
    const oldest = routeCache.keys().next();
    if (oldest.done) break;
    routeCache.delete(oldest.value);
  }
}

// Full precision on purpose: a 5-decimal key would let two distinct pin
// positions share one cached geometry.
function routeKey(points: Coordinates[]) {
  return points.map((point) => `${point.lng},${point.lat}`).join(";");
}

/**
 * One request per day. The API returns per-pair `legs`, so we never need to
 * fan out into N smaller requests. 2.5s is the OSRM budget from the spec; the
 * moment it expires we return a Haversine estimate (1.3 winding / 35 km/h).
 */
export async function fetchDayRoute(
  points: Coordinates[],
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<RouteResult> {
  if (points.length < 2) {
    return {
      distanceKm: 0,
      durationMin: 0,
      geometry: {
        type: "LineString",
        coordinates: points.map((point) => [point.lng, point.lat]),
      },
      legs: [],
      source: "haversine",
      notice: "不足两个停靠点，无需计算车程。",
    };
  }
  const key = routeKey(points);
  const cached = routeCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.value;

  try {
    const timeout = options.timeoutMs ?? 2500;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });
    let response: Response;
    try {
      response = await fetch("/api/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    }
    if (!response.ok) throw new Error(`route HTTP ${response.status}`);
    const parsed = RouteResultSchema.parse(await response.json());
    const value: RouteResult = {
      ...parsed,
      legs:
        parsed.legs?.length === points.length - 1
          ? parsed.legs
          : localRoute(points).legs,
    };
    cacheRoute(key, value);
    return value;
  } catch (error) {
    // A superseded request must not pin an estimate in the cache for 5 minutes.
    if (options.signal?.aborted && error instanceof DOMException) {
      throw error;
    }
    const value = localRoute(
      points,
      "实时路由超过 2.5s，已按球面距离 × 1.3、35km/h 估算。",
    );
    cacheRoute(key, value);
    return value;
  }
}

function legFrom(route: RouteResult, index: number): DriveLeg {
  const leg = route.legs?.[index];
  if (!leg) {
    return { minutes: 0, distanceKm: 0, source: "haversine" };
  }
  return {
    minutes: leg.durationMin,
    distanceKm: leg.distanceKm,
    source: leg.source,
  };
}

export function buildDayLegs(uniqueStops: RouteStop[], route: RouteResult): DayLegs {
  const legs: DayLegs = {
    itemsToNext: {},
    distanceKm: route.distanceKm,
    durationMin: route.durationMin,
    source: route.source,
  };
  for (let index = 0; index < uniqueStops.length - 1; index += 1) {
    const from = uniqueStops[index]!;
    const to = uniqueStops[index + 1]!;
    const drive = legFrom(route, index);
    if (from.role === "node") {
      legs.itemsToNext[from.item.id] = drive;
    }
    if (from.role === "hotel-prev" && to.role === "node") {
      legs.hotelPrevToFirst = drive;
    }
    if (to.role === "hotel-next") {
      legs.lastToHotelNext = drive;
    }
  }
  return legs;
}

export async function computeTripRoutes(
  trip: Trip,
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<DayRouteBundle[]> {
  const days = trip.days.map((entry) => entry.index);
  const results = await Promise.all(
    days.map(async (day) => {
      const displayStops = buildRouteStops(trip, day);
      const unique = uniquifyStops(displayStops);
      if (unique.length < 2) {
        return {
          day,
          route: null,
          legs: {
            itemsToNext: {},
            distanceKm: 0,
            durationMin: 0,
            source: "haversine" as const,
          },
        } satisfies DayRouteBundle;
      }
      const route = await fetchDayRoute(
        unique.map((stop) => stop.coordinates),
        options,
      );
      return {
        day,
        route,
        legs: buildDayLegs(unique, route),
      } satisfies DayRouteBundle;
    }),
  );
  return results;
}

/** Deterministic signature that ignores cached drive fields. */
export function routeSignature(trip: Trip) {
  return trip.days
    .map((day) => {
      const stops = buildRouteStops(trip, day.index)
        .map(
          (stop) =>
            `${stop.role}:${stop.item.id}:${stop.item.dayIndex}:${stop.item.sortOrder}:${stop.item.startTime}:${stop.coordinates.lat.toFixed(5)},${stop.coordinates.lng.toFixed(5)}:${stop.item.hotelStay?.checkInDay ?? ""}-${stop.item.hotelStay?.checkOutDay ?? ""}`,
        )
        .join(">");
      return `${day.index}:${stops}`;
    })
    .join("|");
}

export function formatDrive(drive?: DriveLeg | null) {
  if (!drive) return "";
  return `🚗 车程约 ${Math.max(1, Math.round(drive.minutes))} 分钟 (${drive.distanceKm.toFixed(1)} km)`;
}
