import {
  createStore,
  get,
  keys,
  promisifyRequest,
  set,
  update,
} from "idb-keyval";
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
const DISPLAY_ORDER_KEY = `${GLOBE_STORAGE_PREFIX}:display-order`;

type GlobeStore = <T>(
  txMode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => T | PromiseLike<T>,
) => Promise<T>;

let store: GlobeStore | null = null;

function openGlobeStore(): GlobeStore {
  // `createStore` touches `indexedDB` eagerly, so it must not run at module
  // scope: /globe is prerendered on the server, where that global is absent.
  store ??= createStore("keyval-store", "keyval");
  return store;
}

/**
 * One connection reused by every globe write. The database/store names match
 * idb-keyval's defaults, which is also what the e2e suite opens by hand.
 */
export const globeStore: GlobeStore = (txMode, callback) =>
  openGlobeStore()(txMode, callback);

/** Keys per readwrite transaction: bounds transaction size for 3000-photo imports. */
const GLOBE_WRITE_CHUNK = 256;

/**
 * Hard cap on persisted 1280px previews across all imports. #`MAX_TOTAL_PREVIEWS`
 * in `photo-scanner.ts` budgets one import run; this one bounds what accumulates
 * on disk, evicting the oldest previews first.
 */
export const MAX_STORED_DISPLAYS = 512;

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
    const raw = await get<unknown>(GLOBE_INDEX_KEY, globeStore);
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
  await set(
    GLOBE_INDEX_KEY,
    {
      version: 1 as const,
      photos,
      stats,
      updatedAt: new Date().toISOString(),
    },
    globeStore,
  );
}

export function thumbKey(id: string) {
  return `${THUMB_PREFIX}${id}`;
}

export function displayKey(id: string) {
  return `${DISPLAY_PREFIX}${id}`;
}

export type GlobePhotoWrite = {
  photo: PhotoRecord;
  thumb: Blob;
  /**
   * `display` has three meanings:
   *   - Blob      → store the representative 1280px preview
   *   - null      → delete a stale preview (updated photo that is no longer a
   *                 representative frame)
   *   - undefined → do not touch the display key at all (fresh non-representative
   *                 photo — avoids thousands of needless IndexedDB deletes)
   */
  display?: Blob | null;
};

/**
 * Writes thumbnails + previews for a whole import in a handful of transactions
 * instead of one per key. A failed transaction changes nothing.
 */
export async function putGlobePhotos(
  writes: GlobePhotoWrite[],
): Promise<void> {
  if (!writes.length) return;
  for (let start = 0; start < writes.length; start += GLOBE_WRITE_CHUNK) {
    const chunk = writes.slice(start, start + GLOBE_WRITE_CHUNK);
    await globeStore("readwrite", (store) => {
      for (const write of chunk) {
        store.put(write.thumb, thumbKey(write.photo.id));
        if (write.display) {
          store.put(write.display, displayKey(write.photo.id));
        } else if (write.display === null) {
          store.delete(displayKey(write.photo.id));
        }
      }
      return promisifyRequest(store.transaction);
    });
  }
  const withDisplay = writes
    .filter((write) => Boolean(write.display))
    .map((write) => write.photo.id);
  if (withDisplay.length) await recordDisplayOrder(withDisplay);
}

export async function putGlobePhoto(
  photo: PhotoRecord,
  thumb: Blob,
  display?: Blob | null,
): Promise<void> {
  await putGlobePhotos([{ photo, thumb, display }]);
}

/** Cover-only read: the 240px thumbnail and nothing else. */
export async function getGlobePhotoThumb(id: string): Promise<Blob | undefined> {
  try {
    return await get<Blob>(thumbKey(id), globeStore);
  } catch {
    return undefined;
  }
}

export async function getGlobePhotoBlobs(id: string): Promise<{
  thumb?: Blob;
  display?: Blob;
}> {
  try {
    const [thumb, display] = await Promise.all([
      get<Blob>(thumbKey(id), globeStore),
      get<Blob>(displayKey(id), globeStore),
    ]);
    return { thumb, display };
  } catch {
    return {};
  }
}

export async function removeGlobePhotoBlobs(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await globeStore("readwrite", (store) => {
    for (const id of ids) {
      store.delete(thumbKey(id));
      store.delete(displayKey(id));
    }
    return promisifyRequest(store.transaction);
  });
}

export async function deleteGlobeFootprint(): Promise<void> {
  try {
    const allKeys = await keys(globeStore);
    const ours = allKeys.filter(
      (key): key is string =>
        typeof key === "string" && key.startsWith(GLOBE_STORAGE_PREFIX),
    );
    if (!ours.length) return;
    await globeStore("readwrite", (store) => {
      for (const key of ours) store.delete(key);
      return promisifyRequest(store.transaction);
    });
  } catch {
    // Last-resort cleanup of the index; blobs are namespaced and harmless.
    await globeStore("readwrite", (store) => {
      store.delete(GLOBE_INDEX_KEY);
      return promisifyRequest(store.transaction);
    });
  }
}

async function readDisplayOrder(): Promise<string[]> {
  try {
    const raw = await get<unknown>(DISPLAY_ORDER_KEY, globeStore);
    if (!Array.isArray(raw)) return [];
    return raw.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

/** Append-to-tail write-order log; one read-modify-write transaction. */
async function recordDisplayOrder(ids: string[]): Promise<void> {
  try {
    await update<string[]>(
      DISPLAY_ORDER_KEY,
      (current) => {
        const order = Array.isArray(current)
          ? current.filter((id): id is string => typeof id === "string")
          : [];
        const known = new Set(order);
        for (const id of ids) {
          if (known.has(id)) continue;
          known.add(id);
          order.push(id);
        }
        return order;
      },
      globeStore,
    );
  } catch {
    // The order log is an optimisation; losing it only disables FIFO ordering.
  }
}

/**
 * Keeps persisted previews inside `MAX_STORED_DISPLAYS` by dropping the oldest
 * previews first. Photos still referenced by the current index are never
 * evicted — only leftovers from earlier imports can go.
 */
export async function enforceDisplayBudget(
  currentPhotoIds: Iterable<string>,
): Promise<number> {
  try {
    const allKeys = await keys(globeStore);
    const displayKeys = allKeys.filter(
      (key): key is string =>
        typeof key === "string" && key.startsWith(DISPLAY_PREFIX),
    );
    const overflow = displayKeys.length - MAX_STORED_DISPLAYS;
    if (overflow <= 0) return 0;

    const present = new Set(
      displayKeys.map((key) => key.slice(DISPLAY_PREFIX.length)),
    );
    const keep = new Set<string>();
    for (const id of currentPhotoIds) keep.add(id);

    const order = await readDisplayOrder();
    const ordered = order.filter((id) => present.has(id));
    const loose = [...present].filter((id) => !ordered.includes(id));
    const victims: string[] = [];
    for (const id of [...ordered, ...loose]) {
      if (victims.length >= overflow) break;
      if (keep.has(id)) continue;
      victims.push(id);
    }
    if (!victims.length) return 0;

    const dropped = new Set(victims);
    const nextOrder = order.filter((id) => !dropped.has(id));
    await globeStore("readwrite", (store) => {
      for (const id of victims) store.delete(displayKey(id));
      store.put(nextOrder, DISPLAY_ORDER_KEY);
      return promisifyRequest(store.transaction);
    });
    return victims.length;
  } catch {
    return 0;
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
    const allKeys = await keys(globeStore);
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
