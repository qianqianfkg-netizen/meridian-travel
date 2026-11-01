/**
 * Client-side forward geocoding for "assign camera photos to a place".
 * Nominatim is CORS-enabled; the same descriptive user agent / language rules
 * as the reverse geocoder are applied.
 */

export type ForwardPlace = {
  lat: number;
  lng: number;
  label: string;
  city?: string;
  country?: string;
};

const USER_AGENT =
  "MeridianTravelWorkbench/0.3 (local personal project; +https://example.invalid/meridian)";

export async function forwardGeocode(
  query: string,
  language: "en" | "zh-CN" = "en",
): Promise<ForwardPlace | null> {
  const needle = query.trim();
  if (!needle) return null;
  try {
    const params = new URLSearchParams({
      q: needle,
      format: "jsonv2",
      limit: "1",
      addressdetails: "1",
      "accept-language": language,
    });
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      address?: Record<string, string>;
    }>;
    const row = rows[0];
    const lat = Number(row?.lat);
    const lng = Number(row?.lon);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return null;
    }
    const address = row?.address ?? {};
    return {
      lat,
      lng,
      label:
        row?.display_name ??
        [address.city ?? address.town, address.country]
          .filter(Boolean)
          .join(", ") ??
        needle,
      city:
        address.city ??
        address.town ??
        address.village ??
        address.county ??
        undefined,
      country: address.country ?? undefined,
    };
  } catch {
    return null;
  }
}
