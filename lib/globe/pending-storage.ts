import { del, get, keys, set } from "idb-keyval";
import { z } from "zod";
import { GLOBE_STORAGE_PREFIX } from "@/lib/globe/globe-storage";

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
    const raw = await get<unknown>(PENDING_INDEX_KEY);
    const parsed = PendingIndexSchema.safeParse(raw);
    if (!parsed.success) return [];
    return Promise.all(
      parsed.data.items.map(async (item) => ({
        ...item,
        thumb: await get<Blob>(pendingThumbKey(item.fingerprint)).catch(
          () => undefined,
        ),
      })),
    );
  } catch {
    return [];
  }
}

export async function savePendingPhotos(
  items: PendingRecord[],
): Promise<void> {
  const clean = items.map(({ thumb: _thumb, ...item }) => item);
  await set(PENDING_INDEX_KEY, {
    version: 1 as const,
    items: PendingItemSchema.array().parse(clean),
    updatedAt: new Date().toISOString(),
  });
  await Promise.all(
    items.flatMap((item) =>
      item.thumb
        ? [set(pendingThumbKey(item.fingerprint), item.thumb)]
        : [],
    ),
  );
}

export async function clearPendingPhotos(): Promise<void> {
  try {
    const allKeys = await keys();
    await Promise.all([
      del(PENDING_INDEX_KEY).catch(() => undefined),
      ...allKeys
        .filter(
          (key): key is string =>
            typeof key === "string" && key.startsWith(PENDING_THUMB_PREFIX),
        )
        .map((key) => del(key).catch(() => undefined)),
    ]);
  } catch {
    await del(PENDING_INDEX_KEY).catch(() => undefined);
  }
}

export async function removePendingPhotos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const remove = new Set(ids);
  const existing = await loadPendingPhotos();
  const remaining = existing.filter((item) => !remove.has(item.fingerprint));
  if (remaining.length === existing.length) return;
  await savePendingPhotos(remaining);
  await Promise.all(
    ids.map((id) => del(pendingThumbKey(id)).catch(() => undefined)),
  );
}
