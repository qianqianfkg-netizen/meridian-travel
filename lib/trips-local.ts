import { TripSchema, type Trip } from "@/types/schema";

/**
 * Browser-side trip mirror.
 *
 * The Studio always writes a trip here so「我的行囊」can render it even when
 * Supabase is unconfigured / RLS-blocked / serverless storage is cold.
 * The journeys page merges this list with the server list by `id`, newest
 * `updatedAt` wins.
 */

export const LOCAL_TRIPS_KEY = "meridian:trips:local:v1";
/** Legacy single-trip snapshot written by older Studio builds. */
export const LEGACY_STUDIO_TRIP_KEY = "meridian:studio:last-trip:v1";
export const TRIPS_UPDATED_EVENT = "meridian:trips-updated";

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseTrip(value: unknown): Trip | null {
  const parsed = TripSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function parseTripList(raw: unknown): Trip[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const trip = parseTrip(entry);
    return trip ? [trip] : [];
  });
}

function parseStoredList(raw: string | null): Trip[] {
  if (!raw) return [];
  try {
    return parseTripList(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

/** Read the canonical list plus the legacy single-trip snapshot. */
export function readLocalTrips(): Trip[] {
  const store = storage();
  if (!store) return [];

  const trips: Trip[] = [];
  try {
    trips.push(...parseStoredList(store.getItem(LOCAL_TRIPS_KEY)));
  } catch {
    /* ignore corrupted storage */
  }
  try {
    const legacyRaw = store.getItem(LEGACY_STUDIO_TRIP_KEY);
    if (legacyRaw) {
      const legacy = parseTrip(JSON.parse(legacyRaw) as unknown);
      if (legacy) trips.push(legacy);
    }
  } catch {
    /* ignore corrupted legacy snapshot */
  }

  return mergeTrips([], trips);
}

function writeLocalTrips(trips: Trip[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(LOCAL_TRIPS_KEY, JSON.stringify(trips));
  } catch {
    /* storage may be unavailable in private mode */
  }
}

/** Union two lists by id; the newest `updatedAt` wins. */
export function mergeTrips(
  remote: readonly Trip[],
  local: readonly Trip[],
): Trip[] {
  const byId = new Map<string, Trip>();
  const consider = (trip: Trip) => {
    const previous = byId.get(trip.id);
    if (!previous || trip.updatedAt >= previous.updatedAt) {
      byId.set(trip.id, trip);
    }
  };
  remote.forEach(consider);
  local.forEach(consider);
  return [...byId.values()].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

/** Upsert one trip into localStorage and return the merged list. */
export function saveLocalTrip(trip: Trip): Trip[] {
  const parsed = parseTrip(trip);
  if (!parsed) return readLocalTrips();
  const merged = mergeTrips(readLocalTrips(), [parsed]);
  writeLocalTrips(merged);
  return merged;
}

export function removeLocalTrip(id: string): Trip[] {
  const next = readLocalTrips().filter((trip) => trip.id !== id);
  writeLocalTrips(next);
  return next;
}

/** Notify same-tab listeners (journeys page) that trips changed. */
export function emitTripsUpdated(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(TRIPS_UPDATED_EVENT));
  } catch {
    /* CustomEvent may be unavailable in very old browsers */
  }
}
