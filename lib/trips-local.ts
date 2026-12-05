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
export const LEGACY_TRIP_MIRROR_KEY = LEGACY_STUDIO_TRIP_KEY;
export const TRIPS_UPDATED_EVENT = "meridian:trips-updated";
const TOMBSTONES_KEY = "meridian:trips:tombstones:v1";

type DeleteTombstone = { id: string; deletedAt: string };
type WriteResult = { ok: boolean; error?: string };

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

export function readDeleteTombstones(): DeleteTombstone[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(TOMBSTONES_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      if (typeof entry !== "object" || entry === null) return [];
      const { id, deletedAt } = entry as Record<string, unknown>;
      if (typeof id !== "string" || typeof deletedAt !== "string") return [];
      return [{ id, deletedAt }];
    });
  } catch {
    return [];
  }
}

function writeDeleteTombstones(entries: DeleteTombstone[]): WriteResult {
  const store = storage();
  if (!store) return { ok: false, error: "浏览器存储不可用" };
  try {
    store.setItem(TOMBSTONES_KEY, JSON.stringify(entries));
    return { ok: true };
  } catch {
    return { ok: false, error: "浏览器存储空间不足或不可用" };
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

function writeLocalTrips(trips: Trip[]): WriteResult {
  const store = storage();
  if (!store) return { ok: false, error: "浏览器存储不可用" };
  try {
    store.setItem(LOCAL_TRIPS_KEY, JSON.stringify(trips));
    return { ok: true };
  } catch {
    return { ok: false, error: "浏览器存储空间不足或不可用" };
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

/**
 * Deletes are explicit: a remote row only survives if it was revised strictly
 * after the tombstone. An empty remote response never hides a local trip.
 */
export function mergeTripsWithTombstones(
  remote: readonly Trip[],
  local: readonly Trip[],
  tombstones: readonly DeleteTombstone[] = readDeleteTombstones(),
): Trip[] {
  const deletedAt = new Map(tombstones.map((entry) => [entry.id, entry.deletedAt]));
  const keptRemote = remote.filter((trip) => {
    const deleted = deletedAt.get(trip.id);
    return !deleted || trip.updatedAt > deleted;
  });
  return mergeTrips(keptRemote, local.filter((trip) => !deletedAt.has(trip.id)));
}

/** Upsert one trip into localStorage and return the merged list. */
export function saveLocalTrip(trip: Trip): {
  ok: boolean;
  trips: Trip[];
  error?: string;
} {
  const parsed = parseTrip(trip);
  if (!parsed) return { ok: false, trips: readLocalTrips(), error: "行程数据格式无效" };
  const merged = mergeTrips(readLocalTrips(), [parsed]);
  const written = writeLocalTrips(merged);
  if (!written.ok) return { ok: false, trips: merged, error: written.error };

  const tombstones = readDeleteTombstones().filter((entry) => entry.id !== parsed.id);
  const tombstoneResult = writeDeleteTombstones(tombstones);
  if (!tombstoneResult.ok) return { ok: false, trips: merged, error: tombstoneResult.error };

  return { ok: true, trips: merged };
}

export function removeLocalTrip(id: string): {
  ok: boolean;
  trips: Trip[];
  error?: string;
} {
  const store = storage();
  const next = readLocalTrips().filter((trip) => trip.id !== id);
  const written = writeLocalTrips(next);
  if (!written.ok) return { ok: false, trips: next, error: written.error };

  const tombstoned = writeDeleteTombstones([
    ...readDeleteTombstones().filter((entry) => entry.id !== id),
    { id, deletedAt: new Date().toISOString() },
  ]);
  if (!tombstoned.ok) return { ok: false, trips: next, error: tombstoned.error };

  if (store) {
    try {
      store.removeItem(LEGACY_STUDIO_TRIP_KEY);
    } catch {
      /* ignore corrupted storage */
    }
  }
  return { ok: true, trips: next };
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
