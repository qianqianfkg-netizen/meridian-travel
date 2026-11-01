/**
 * Curated, high-availability Unsplash fallbacks for landmark / attraction
 * imagery. Used as the second tier of the onError ladder:
 *   real source → Wikimedia/Unsplash retry → curated pool → in-house SVG art.
 *
 * IDs are stable Unsplash photo IDs already used elsewhere in the project,
 * so they are safe to hotlink without an API key.
 */

const UNSPLASH_PHOTO_IDS = [
  "1478436127897-769e1b3f0f36", // torii gate
  "1502602898657-3e91760cbb34", // paris rooftops
  "1504893524553-b855bce32c67", // iceland road
  "1524231757912-21f4fe3a7200", // istanbul domes
  "1570939274717-7eda259b50ed", // cappadocia balloons
  "1519681393784-d120267933ba", // alpine ridge
  "1476514525535-07fb3b4ae5f1", // lake & mountains
  "1469474968028-56623f02e42e", // sunlit valley
  "1441974231531-c6227db76b6e", // forest light
  "1500530855697-b586d89ba3ee", // coastline
  "1499856871958-5b9627545d1a", // museum corridor
] as const;

function unsplash(id: string, width = 1400): string {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;
}

export const CURATED_LANDSCAPE_FALLBACKS: readonly string[] =
  UNSPLASH_PHOTO_IDS.map((id) => unsplash(id));

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic rotation: the same landmark always starts from the same
 * fallback, and consecutive cards get different images (step 3 over 11 IDs).
 */
export function curatedFallbacksFor(
  seed: string,
  count = 3,
  width = 1400,
): string[] {
  const total = UNSPLASH_PHOTO_IDS.length;
  const start = hashSeed(seed || "meridian") % total;
  const picks: string[] = [];
  for (let index = 0; index < Math.min(count, total); index += 1) {
    const slot = (start + index * 3) % total;
    picks.push(unsplash(UNSPLASH_PHOTO_IDS[slot]!, width));
  }
  return picks;
}
