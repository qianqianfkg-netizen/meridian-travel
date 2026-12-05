import {
  CountryBriefingSchema,
  type CountryBriefing,
} from "@/types/schema";
import {
  readDataFile,
  writeDataFileAtomic,
} from "@/lib/server/data-dir";

/**
 * Two-level cache for generated country briefings.
 *
 * 1. Supabase (`country_briefings`) when both env vars are present.
 * 2. A local server-side JSON file (`.data/briefings.json`) otherwise.
 *
 * Cache hits are zero-token and near-instant, which is the whole point:
 * friends searching the same country twice should never pay twice.
 */

const CACHE_FILE = "briefings.json";
const CACHE_VERSION = 1;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

type CacheEntry = {
  briefing: CountryBriefing;
  cachedAt: string;
};

type CacheFile = {
  version: number;
  entries: Record<string, CacheEntry>;
};

export type CacheHit = {
  briefing: CountryBriefing;
  store: "supabase" | "file";
};

export function briefingSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function normalise(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s·・,，.。'’"“”\-_/\\()（）]/g, "");
}

function cacheKey(briefing: CountryBriefing) {
  return (
    briefing.countryCode.trim().toLowerCase() ||
    normalise(briefing.countryName) ||
    normalise(briefing.nameEn ?? "")
  );
}

function matches(briefing: CountryBriefing, query: string) {
  const needle = normalise(query);
  if (!needle) return false;
  return (
    needle === normalise(briefing.countryName) ||
    needle === normalise(briefing.nameEn ?? "") ||
    needle === briefing.countryCode.toLowerCase() ||
    needle === normalise(cacheKey(briefing)) ||
    normalise(briefing.countryName).includes(needle) ||
    normalise(briefing.nameEn ?? "").includes(needle)
  );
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

async function readSupabaseCache(query: string): Promise<CountryBriefing | null> {
  if (!briefingSupabaseConfigured()) return null;
  const key = encodeURIComponent(query.trim().toLowerCase());
  const rows = await supabaseRequest<Array<{ payload: unknown }>>(
    `country_briefings?select=payload&or=(country_key.eq.${key},country_code.eq.${encodeURIComponent(
      query.trim().toUpperCase(),
    )})&limit=1`,
  );
  const parsed = rows[0]?.payload
    ? CountryBriefingSchema.safeParse(rows[0].payload)
    : null;
  if (parsed?.success && matches(parsed.data, query)) return parsed.data;
  return null;
}

async function writeSupabaseCache(briefing: CountryBriefing) {
  if (!briefingSupabaseConfigured()) return;
  await supabaseRequest("country_briefings?on_conflict=country_key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([
      {
        country_key: cacheKey(briefing),
        country_name: briefing.countryName,
        country_code: briefing.countryCode,
        payload: briefing,
        updated_at: briefing.updatedAt,
      },
    ]),
  });
}

/**
 * Look up a cached briefing. Supabase wins when configured; the local file
 * is always checked as a fallback so a transient Supabase outage cannot
 * turn a warm cache into a paid token request.
 */
export async function readBriefingCache(
  query: string,
): Promise<CacheHit | null> {
  if (briefingSupabaseConfigured()) {
    try {
      const hit = await readSupabaseCache(query);
      if (hit) return { briefing: hit, store: "supabase" };
    } catch (error) {
      console.warn("[briefing-cache] Supabase read failed, using file", error);
    }
  }

  const file = await readFileCache();
  for (const entry of Object.values(file.entries)) {
    const parsed = CountryBriefingSchema.safeParse(entry.briefing);
    if (parsed.success && matches(parsed.data, query)) {
      return { briefing: parsed.data, store: "file" };
    }
  }
  return null;
}

export async function writeBriefingCache(briefing: CountryBriefing) {
  const validated = CountryBriefingSchema.parse(briefing);
  if (briefingSupabaseConfigured()) {
    try {
      await writeSupabaseCache(validated);
    } catch (error) {
      console.warn("[briefing-cache] Supabase write failed, keeping file copy", error);
    }
  }
  await serialise(async () => {
    const file = await readFileCache();
    file.entries[cacheKey(validated)] = {
      briefing: validated,
      cachedAt: new Date().toISOString(),
    };
    // Keep the cache bounded; this is a personal/team workbench, not a CDN.
    const entries = Object.entries(file.entries)
      .sort((a, b) => b[1].cachedAt.localeCompare(a[1].cachedAt))
      .slice(0, 200);
    file.entries = Object.fromEntries(entries);
    await writeFileCache(file);
  });
}

export async function listCachedBriefings(): Promise<CountryBriefing[]> {
  const file = await readFileCache();
  return Object.values(file.entries)
    .flatMap((entry) => {
      const raw = entry.briefing as Record<string, unknown>;
      if (
        typeof raw.image === "string" &&
        (raw.image.includes("安全占位") || raw.image.includes("placeholder"))
      ) {
        return [];
      }
      const parsed = CountryBriefingSchema.safeParse(entry.briefing);
      return parsed.success ? [parsed.data] : [];
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
