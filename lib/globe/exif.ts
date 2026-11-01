import exifr from "exifr";

/**
 * Local (zero-network) EXIF extraction.
 *
 * GPS and timestamp extraction are intentionally independent from any
 * geocoding HTTP call: a failed reverse-geocode request must never turn a
 * photo with coordinates into an "unlocated" photo.
 */

export type PhotoExif = {
  gps: { lat: number; lng: number } | null;
  takenAt?: string;
  camera?: string;
  width?: number;
  height?: number;
};

function validCoords(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    Math.abs(latNum) > 90 ||
    Math.abs(lngNum) > 180
  ) {
    return null;
  }
  // (0, 0) is the null island placeholder some cameras write.
  if (Math.abs(latNum) < 0.0001 && Math.abs(lngNum) < 0.0001) return null;
  return { lat: latNum, lng: lngNum };
}

/** EXIF DMS ([deg, min, sec] + N/S/E/W) → signed decimal degrees. */
export function dmsToDecimal(value: unknown, ref: unknown): number | undefined {
  const negative = typeof ref === "string" && /^[SW]/i.test(ref.trim());
  const sign = negative ? -1 : 1;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.abs(value) <= 180 ? sign * Math.abs(value) : undefined;
  }
  if (Array.isArray(value) && value.length >= 2) {
    const parts = value.map((part) => Number(part));
    if (parts.every((part) => Number.isFinite(part))) {
      const [deg = 0, min = 0, sec = 0] = parts;
      return sign * (Math.abs(deg) + min / 60 + sec / 3600);
    }
  }
  if (typeof value === "string") {
    const match = value
      .match(/(-?\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)?\D*(\d+(?:\.\d+)?)?/)
      ?.slice(1)
      .map((part) => (part ? Number(part) : 0));
    if (match && Number.isFinite(match[0])) {
      const [deg = 0, min = 0, sec = 0] = match;
      return sign * (Math.abs(deg) + min / 60 + sec / 3600);
    }
  }
  return undefined;
}

function localIsoString(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
  const offsetRest = Math.abs(offsetMinutes) % 60;
  const offset = `${sign}${pad(offsetHours)}:${pad(offsetRest)}`;
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset}`
  );
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

/**
 * Priority 1: `exifr.gps(file)` — best compatibility for iPhone HEIC/JPG and
 * Android. Priority 2: full `exifr.parse(file, true)` and manual DMS math.
 */
export async function extractPhotoGps(
  file: File,
): Promise<{ lat: number; lng: number } | null> {
  try {
    const gps = (await exifr.gps(file)) as
      | { latitude?: number; longitude?: number }
      | undefined;
    const direct = validCoords(gps?.latitude, gps?.longitude);
    if (direct) return direct;
  } catch {
    /* fall through to the full parse */
  }

  try {
    const meta = (await exifr.parse(file, true)) as
      | Record<string, unknown>
      | undefined;
    if (meta) {
      const direct = validCoords(meta.latitude, meta.longitude);
      if (direct) return direct;
      const lat = dmsToDecimal(meta.GPSLatitude, meta.GPSLatitudeRef);
      const lng = dmsToDecimal(meta.GPSLongitude, meta.GPSLongitudeRef);
      if (lat !== undefined && lng !== undefined) {
        return validCoords(lat, lng);
      }
    }
  } catch {
    /* no readable GPS */
  }
  return null;
}

/** Timestamp + camera metadata; timestamp falls back to file.lastModified. */
export async function extractPhotoMeta(
  file: File,
  options: { timestampOffsetHours?: number } = {},
): Promise<PhotoExif> {
  const gps = await extractPhotoGps(file);
  let meta: Record<string, unknown> | undefined;
  try {
    meta = (await exifr.parse(file, {
      exif: true,
      tiff: true,
      xmp: true,
      gps: true,
      interop: true,
    })) as Record<string, unknown> | undefined;
  } catch {
    meta = undefined;
  }

  const date =
    asDate(meta?.DateTimeOriginal) ??
    asDate(meta?.CreateDate) ??
    asDate(meta?.ModifyDate) ??
    (file.lastModified ? new Date(file.lastModified) : null);
  if (date && options.timestampOffsetHours) {
    date.setTime(date.getTime() + options.timestampOffsetHours * 3600_000);
  }
  const make = typeof meta?.Make === "string" ? meta.Make.trim() : "";
  const model = typeof meta?.Model === "string" ? meta.Model.trim() : "";
  return {
    gps,
    takenAt: date ? localIsoString(date) : undefined,
    camera: [make, model].filter(Boolean).join(" ") || undefined,
    width:
      Number(meta?.ExifImageWidth ?? meta?.ImageWidth ?? 0) || undefined,
    height:
      Number(meta?.ExifImageHeight ?? meta?.ImageHeight ?? 0) || undefined,
  };
}
