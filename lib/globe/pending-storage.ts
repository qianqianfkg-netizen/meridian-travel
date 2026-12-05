import { get, keys, promisifyRequest } from "idb-keyval";
import { z } from "zod";
import { GLOBE_STORAGE_PREFIX, globeStore } from "@/lib/globe/globe-storage";

/**
 * GPS-less camera photos waiting for manual placement.
 * Stored under the same `terramind:globe:v1` namespace so "clear footprint"
 * removes them together with the albums.
 */

export const PENDING_INDEX_KEY = `${GLOBE_STORAGE_PREFIX}:pending`;
const PENDING_THUMB_PREFIX = `${GLOBE_STORAGE_PREFIX}:pending-thumb:`;

export const PendingItemSchema = z.object({
  fingerprint: z.string(),
  fileName: z.string(),
  fileSize: z.number(),
  lastModified: z.number(),
  takenAt: z.string().optional(),
  camera: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  place: z.string().optional(),
});

export type PendingItem = z.infer<typeof PendingItemSchema>;
export type PendingRecord = PendingItem & { thumb?: Blob };

const PendingIndexSchema = z.object({
  version: z.literal(1),
  items: z.array(PendingItemSchema),
  updatedAt: z.string(),
});

function pendingThumbKey(id: string) {
  return `${PENDING_THUMB_PREFIX}${id}`;
}

export async function loadPendingPhotos(): Promise<PendingRecord[]> {
  try {
    const raw = await get<unknown>(PENDING_INDEX_KEY, globeStore);
    const parsed = PendingIndexSchema.safeParse(raw);
    if (!parsed.success) return [];
    return Promise.all(
      parsed.data.items.map(async (item) => ({
        ...item,
        thumb: await get<Blob>(pendingThumbKey(item.fingerprint), globeStore).catch(
          () => undefined,
        ),
      })),
    );
  } catch {
    return [];
  }
}

/** Index + every thumbnail land in one transaction, so a crash cannot split them. */
export async function savePendingPhotos(
  items: PendingRecord[],
): Promise<void> {
  const clean = items.map(({ thumb: _thumb, ...item }) => item);
  const index = {
    version: 1 as const,
    items: PendingItemSchema.array().parse(clean),
    updatedAt: new Date().toISOString(),
  };
  await globeStore("readwrite", (store) => {
    store.put(index, PENDING_INDEX_KEY);
    for (const item of items) {
      if (item.thumb) store.put(item.thumb, pendingThumbKey(item.fingerprint));
    }
    return promisifyRequest(store.transaction);
  });
}

export async function clearPendingPhotos(): Promise<void> {
  try {
    const allKeys = await keys(globeStore);
    const stale = allKeys.filter(
      (key): key is string =>
        typeof key === "string" && key.startsWith(PENDING_THUMB_PREFIX),
    );
    await globeStore("readwrite", (store) => {
      store.delete(PENDING_INDEX_KEY);
      for (const key of stale) store.delete(key);
      return promisifyRequest(store.transaction);
    });
  } catch {
    // Last resort: a single delete, still in one transaction.
    await globeStore("readwrite", (store) => {
      store.delete(PENDING_INDEX_KEY);
      return promisifyRequest(store.transaction);
    }).catch(() => undefined);
  }
}

export async function removePendingPhotos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const remove = new Set(ids);
  const existing = await loadPendingPhotos();
  const remaining = existing.filter((item) => !remove.has(item.fingerprint));
  if (remaining.length === existing.length) return;
  const keep = new Set(remaining.map((item) => item.fingerprint));
  const dropped = [...remove].filter((id) => !keep.has(id));
  const index = {
    version: 1 as const,
    items: remaining.map(({ thumb: _thumb, ...item }) => item),
    updatedAt: new Date().toISOString(),
  };
  await globeStore("readwrite", (store) => {
    store.put(index, PENDING_INDEX_KEY);
    for (const id of dropped) store.delete(pendingThumbKey(id));
    return promisifyRequest(store.transaction);
  });
}
