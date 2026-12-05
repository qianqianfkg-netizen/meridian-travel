import { TripSchema, type Trip } from "@/types/schema";
import { seedTrips } from "@/lib/seed";
import {
  ensureDataDir,
  readDataFile,
  writeDataFileAtomic,
} from "@/lib/server/data-dir";

const TRIPS_FILE = "trips.json";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Module 4 uses `trip_projects` as the canonical cloud table. Deployments from
 * earlier modules only have `trips`, so reads/writes gracefully fall back.
 */
const TRIP_TABLES = [
  process.env.SUPABASE_TRIP_TABLE?.trim() || "trip_projects",
  "trips",
] as const;

type StoreMode = "supabase" | "file";

function storeMode(): StoreMode {
  return SUPABASE_URL && SUPABASE_KEY ? "supabase" : "file";
}

export function storageInfo() {
  return {
    mode: storeMode(),
    persistent: storeMode() === "supabase",
    table: storeMode() === "supabase" ? TRIP_TABLES[0] : null,
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();

function serialise<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function ensureFile(): Promise<Trip[]> {
  await ensureDataDir();
  const raw = await readDataFile(TRIPS_FILE);
  if (raw !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new Error("Invalid trips file");
    }
    if (!Array.isArray(parsed)) throw new Error("Invalid trips file");
    return parsed
      .map((entry) => TripSchema.safeParse(entry))
      .filter((entry) => entry.success)
      .map((entry) => entry.data);
  }
  const trips = seedTrips();
  await writeDataFileAtomic(TRIPS_FILE, JSON.stringify(trips, null, 2));
  return trips;
}

async function writeFile(trips: Trip[]) {
  await writeDataFileAtomic(TRIPS_FILE, JSON.stringify(trips, null, 2));
}

function supabaseHeaders() {
  return {
    apikey: SUPABASE_KEY ?? "",
    Authorization: `Bearer ${SUPABASE_KEY ?? ""}`,
    "Content-Type": "application/json",
  };
}

async function supabaseRequest<T>(
  pathname: string,
  init: RequestInit = {},
): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("Supabase not configured");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
    ...init,
    headers: { ...supabaseHeaders(), ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

async function listFromSupabase(): Promise<Trip[]> {
  let lastError: unknown;
  for (const table of TRIP_TABLES) {
    try {
      const rows = await supabaseRequest<Array<{ data: unknown }>>(
        `${table}?select=data&order=updated_at.desc`,
      );
      return rows
        .map((row) => TripSchema.safeParse(row.data))
        .filter((entry) => entry.success)
        .map((entry) => entry.data);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Supabase trips unavailable");
}

async function findInSupabase(id: string): Promise<Trip[]> {
  let lastError: unknown;
  for (const table of TRIP_TABLES) {
    try {
      const rows = await supabaseRequest<Array<{ data: unknown }>>(
        `${table}?select=data&id=eq.${encodeURIComponent(id)}&limit=1`,
      );
      return rows
        .map((row) => TripSchema.safeParse(row.data))
        .filter((entry) => entry.success)
        .map((entry) => entry.data);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Supabase trips unavailable");
}

async function upsertSupabase(trip: Trip) {
  let lastError: unknown;
  for (const table of TRIP_TABLES) {
    try {
      await supabaseRequest(`${table}?on_conflict=id`, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify([
          {
            id: trip.id,
            data: trip,
            updated_at: new Date().toISOString(),
          },
        ]),
      });
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Supabase trips unavailable");
}

export async function listTrips(): Promise<Trip[]> {
  if (storeMode() === "supabase") {
    try {
      const trips = await listFromSupabase();
      return trips.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      console.warn("[store] Supabase unavailable, using local file", error);
    }
  }
  const trips = await ensureFile();
  return trips.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getTrip(id: string): Promise<Trip | null> {
  if (storeMode() === "supabase") {
    try {
      const [trip] = await findInSupabase(id);
      if (trip) return trip;
    } catch (error) {
      console.warn("[store] Supabase single-trip read failed, using local file", error);
    }
  }
  const trips = await ensureFile();
  return trips.find((trip) => trip.id === id) ?? null;
}

export async function upsertTrip(trip: Trip): Promise<Trip> {
  const validated = TripSchema.parse(trip);
  if (storeMode() === "supabase") {
    try {
      await upsertSupabase(validated);
      return validated;
    } catch (error) {
      // Keep the generation: the client still mirrors this trip in
      // localStorage, so「我的行囊」remains usable even when Supabase/RLS fails.
      console.warn(
        "[store] Supabase trip_projects upsert failed; persisting to file fallback instead:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  return serialise(async () => {
    const trips = await ensureFile();
    const index = trips.findIndex((entry) => entry.id === validated.id);
    if (index >= 0) trips[index] = validated;
    else trips.unshift(validated);
    await writeFile(trips);
    return validated;
  });
}

export async function deleteTrip(id: string): Promise<boolean> {
  let cloudDeleted = false;
  if (storeMode() === "supabase") {
    for (const table of TRIP_TABLES) {
      try {
        await supabaseRequest(`${table}?id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        cloudDeleted = true;
      } catch (error) {
        console.warn(`[store] Supabase delete failed on ${table}`, error);
      }
    }
  }

  const fileDeleted = await serialise(async () => {
    const trips = await ensureFile();
    const next = trips.filter((trip) => trip.id !== id);
    if (next.length === trips.length) return false;
    await writeFile(next);
    return true;
  });
  return cloudDeleted || fileDeleted;
}
