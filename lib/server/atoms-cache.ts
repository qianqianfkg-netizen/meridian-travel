import {
  DestinationAtomSchema,
  type DestinationAtom,
} from "@/types/atom";
import { normaliseKey } from "@/lib/atoms/atom-utils";
import {
  dataFilePath,
  readDataFile,
  writeDataFileAtomic,
} from "@/lib/server/data-dir";

/**
 * Two-level atom cache.
 *
 * 1. Supabase `destination_atoms` when `NEXT_PUBLIC_SUPABASE_URL` and a key
 *    are configured.
 * 2. Local `.data/atoms.json` otherwise (and as a fallback when Supabase is
 *    down, so a transient outage never burns tokens).
 *
 * Cache hits are zero-token. `forceRefresh` skips both layers.
 */

const CACHE_FILE = "atoms.json";
const CACHE_VERSION = 1;
const MAX_ENTRIES = 240;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export type AtomCacheKind = "attraction" | "restaurant" | "mixed";

type CacheEntry = {
  kind: AtomCacheKind;
  destination: string;
  city?: string;
  atoms: DestinationAtom[];
  cachedAt: string;
};

type CacheFile = {
  version: number;
  entries: Record<string, CacheEntry>;
};

export type AtomCacheHit = {
  atoms: DestinationAtom[];
  store: "supabase" | "file";
  cachedAt: string;
};

export function atomsSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function atomCacheStore(): "supabase" | "file" {
  return atomsSupabaseConfigured() ? "supabase" : "file";
}

export function attractionCacheKey(
  destination: string,
  options: { theme?: string; limit?: number } = {},
) {
  return `attractions:${normaliseKey(destination)}:${normaliseKey(
    options.theme ?? "",
  )}:${options.limit ?? 0}`;
}

export function restaurantCacheKey(
  destination: string,
  cityOrArea?: string,
  options: { theme?: string; limit?: number } = {},
) {
  return `restaurants:${normaliseKey(destination)}:${normaliseKey(
    cityOrArea ?? "",
  )}:${normaliseKey(options.theme ?? "")}:${options.limit ?? 0}`;
}

function matchesKind(atom: DestinationAtom, kind: AtomCacheKind) {
  if (kind === "mixed") return true;
  return atom.kind === kind;
}

async function readFileCache(): Promise<CacheFile> {
  const raw = await readDataFile(CACHE_FILE);
  if (!raw) return { version: CACHE_VERSION, entries: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<CacheFile>;
    if (!parsed || typeof parsed !== "object" || !parsed.entries) {
      return { version: CACHE_VERSION, entries: {} };
    }
    return {
      version: CACHE_VERSION,
      entries: parsed.entries as Record<string, CacheEntry>,
    };
  } catch {
    return { version: CACHE_VERSION, entries: {} };
  }
}

let writeQueue: Promise<unknown> = Promise.resolve();

function serialise<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function writeFileCache(file: CacheFile) {
  await writeDataFileAtomic(CACHE_FILE, JSON.stringify(file, null, 2));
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
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Supabase not configured");
  }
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

function reviveAtoms(payload: unknown, kind: AtomCacheKind) {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((candidate) => {
    const parsed = DestinationAtomSchema.safeParse(candidate);
    return parsed.success && matchesKind(parsed.data, kind)
      ? [parsed.data]
      : [];
  });
}

async function readSupabaseCache(
  key: string,
  kind: AtomCacheKind,
): Promise<AtomCacheHit | null> {
  if (!atomsSupabaseConfigured()) return null;
  const rows = await supabaseRequest<
    Array<{ payload: unknown; updated_at?: string }>
  >(
    `destination_atoms?select=payload,updated_at&atom_key=eq.${encodeURIComponent(
      key,
    )}&limit=1`,
  );
  const row = rows[0];
  if (!row) return null;
  const atoms = reviveAtoms(row.payload, kind);
  if (!atoms.length) return null;
  return {
    atoms,
    store: "supabase",
    cachedAt: row.updated_at ?? new Date().toISOString(),
  };
}

async function writeSupabaseCache(
  key: string,
  kind: AtomCacheKind,
  atoms: DestinationAtom[],
  meta: { destination: string; city?: string },
) {
  if (!atomsSupabaseConfigured()) return;
  await supabaseRequest("destination_atoms?on_conflict=atom_key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([
      {
        atom_key: key,
        kind,
        destination: meta.destination,
        city: meta.city ?? null,
        payload: atoms,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
}

export async function readAtomsCache(
  key: string,
  kind: AtomCacheKind,
): Promise<AtomCacheHit | null> {
  if (atomsSupabaseConfigured()) {
    try {
      const hit = await readSupabaseCache(key, kind);
      if (hit) return hit;
    } catch (error) {
      console.warn("[atoms-cache] Supabase read failed, using file", error);
    }
  }

  const file = await readFileCache();
  const entry = file.entries[key];
  if (!entry) return null;
  const atoms = reviveAtoms(entry.atoms, kind);
  if (!atoms.length) return null;
  return { atoms, store: "file", cachedAt: entry.cachedAt };
}

export async function writeAtomsCache(
  key: string,
  kind: AtomCacheKind,
  atoms: DestinationAtom[],
  meta: { destination: string; city?: string },
) {
  if (!atoms.length) return;
  if (atomsSupabaseConfigured()) {
    try {
      await writeSupabaseCache(key, kind, atoms, meta);
    } catch (error) {
      console.warn(
        "[atoms-cache] Supabase write failed, keeping file copy",
        error,
      );
    }
  }

  await serialise(async () => {
    const file = await readFileCache();
    file.entries[key] = {
      kind,
      destination: meta.destination,
      city: meta.city,
      atoms,
      cachedAt: new Date().toISOString(),
    };
    const entries = Object.entries(file.entries)
      .sort((a, b) => b[1].cachedAt.localeCompare(a[1].cachedAt))
      .slice(0, MAX_ENTRIES);
    file.entries = Object.fromEntries(entries);
    await writeFileCache(file);
  });
}

export function atomsCacheFile() {
  return dataFilePath(CACHE_FILE);
}
