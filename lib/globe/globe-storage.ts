import { del, get, keys, set } from "idb-keyval";
import { z } from "zod";
import { PhotoRecordSchema, type PhotoRecord } from "@/types/schema";
import type { ScanStats } from "@/types/globe";

/**
 * Every globe key lives under one namespace, so "clear local footprint"
 * can never touch the trip store, the atoms cache or anything else.
 */
export const GLOBE_STORAGE_PREFIX = "terramind:globe:v1";
export const GLOBE_INDEX_KEY = `${GLOBE_STORAGE_PREFIX}:index`;
const THUMB_PREFIX = `${GLOBE_STORAGE_PREFIX}:thumb:`;
const DISPLAY_PREFIX = `${GLOBE_STORAGE_PREFIX}:display:`;

const ScanStatsSchema = z.object({
  scanned: z.number().int().nonnegative(),
  located: z.number().int().nonnegative(),
  ignored: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  added: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
});

const IndexSchema = z.object({
  version: z.literal(1),
  photos: z.array(PhotoRecordSchema),
  stats: ScanStatsSchema.optional(),
  updatedAt: z.string(),
});

export type GlobeFootprint = {
  photos: PhotoRecord[];
  stats?: ScanStats;
  updatedAt: string;
};

export async function loadGlobeFootprint(): Promise<GlobeFootprint | null> {
  try {
    const raw = await get<unknown>(GLOBE_INDEX_KEY);
    if (!raw) return null;
    const parsed = IndexSchema.safeParse(raw);
    if (!parsed.success) return null;
    return {
      photos: parsed.data.photos,
      stats: parsed.data.stats,
      updatedAt: parsed.data.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function saveGlobeIndex(
  photos: PhotoRecord[],
  stats?: ScanStats,
): Promise<void> {
  await set(GLOBE_INDEX_KEY, {
    version: 1 as const,
    photos,
    stats,
    updatedAt: new Date().toISOString(),
  });
}

export function thumbKey(id: string) {
  return `${THUMB_PREFIX}${id}`;
}

export function displayKey(id: string) {
  return `${DISPLAY_PREFIX}${id}`;
}

/**
 * `display` has three meanings:
 *   - Blob      → store the representative 1280px preview
 *   - null      → delete a stale preview (updated photo that is no longer a
 *                 representative frame)
 *   - undefined → do not touch the display key at all (fresh non-representative
 *                 photo — avoids thousands of needless IndexedDB deletes)
 */
export async function putGlobePhoto(
  photo: PhotoRecord,
  thumb: Blob,
  display?: Blob | null,
): Promise<void> {
  const operations: Array<Promise<unknown>> = [set(thumbKey(photo.id), thumb)];
  if (display) {
    operations.push(set(displayKey(photo.id), display));
  } else if (display === null) {
    operations.push(del(displayKey(photo.id)).catch(() => undefined));
  }
  await Promise.all(operations);
}

export async function getGlobePhotoBlobs(id: string): Promise<{
  thumb?: Blob;
  display?: Blob;
}> {
  try {
    const [thumb, display] = await Promise.all([
      get<Blob>(thumbKey(id)),
      get<Blob>(displayKey(id)),
    ]);
    return { thumb, display };
  } catch {
    return {};
  }
}

export async function removeGlobePhotoBlobs(ids: string[]): Promise<void> {
  await Promise.all(
    ids.flatMap((id) => [
      del(thumbKey(id)).catch(() => undefined),
      del(displayKey(id)).catch(() => undefined),
    ]),
  );
}

export async function deleteGlobeFootprint(): Promise<void> {
  try {
    const allKeys = await keys();
    await Promise.all(
      allKeys
        .filter(
          (key) =>
            typeof key === "string" && key.startsWith(GLOBE_STORAGE_PREFIX),
        )
        .map((key) => del(key).catch(() => undefined)),
    );
  } catch {
    // Last-resort cleanup of the index; blobs are namespaced and harmless.
    await del(GLOBE_INDEX_KEY).catch(() => undefined);
  }
}

/** Used by the e2e suite to prove thumbnails are really in IndexedDB. */
export async function countGlobeStoredKeys(): Promise<{
  total: number;
  thumbs: number;
  displays: number;
  hasIndex: boolean;
}> {
  try {
    const allKeys = await keys();
    const ours = allKeys.filter(
      (key): key is string =>
        typeof key === "string" && key.startsWith(GLOBE_STORAGE_PREFIX),
    );
    return {
      total: ours.length,
      thumbs: ours.filter((key) => key.startsWith(THUMB_PREFIX)).length,
      displays: ours.filter((key) => key.startsWith(DISPLAY_PREFIX)).length,
      hasIndex: ours.includes(GLOBE_INDEX_KEY),
    };
  } catch {
    return { total: 0, thumbs: 0, displays: 0, hasIndex: false };
  }
}
