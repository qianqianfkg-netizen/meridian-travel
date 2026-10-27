/**
 * Ask the Unsplash CDN for a rendition that matches the slot. Demo imagery is
 * the only remote source in the app; data URLs and local art are returned
 * untouched so IndexedDB thumbnails and SVG fallbacks keep working.
 */
export function optimizedImage(url: string | undefined, width?: number) {
  if (!url || !width) return url;
  if (!/^https?:\/\//i.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.endsWith("unsplash.com")) return url;
    parsed.searchParams.set("w", String(width));
    parsed.searchParams.set("q", "78");
    parsed.searchParams.set("auto", "format");
    parsed.searchParams.set("fit", "crop");
    return parsed.toString();
  } catch {
    return url;
  }
}
