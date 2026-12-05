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

/**
 * Progressive scan windows, in bytes.
 *
 * Almost every JPEG/HEIC keeps its EXIF APP1 block at the head of the file, so
 * one 64 KB pass settles the vast majority of photos. Some bodies (notably
 * Android models that pad the header with `COM` segments) push the GPS IFD
 * past that point, which is why a second, wider pass exists.
 *
 * Why slice instead of handing exifr the whole `File`: exifr's incremental
 * Blob reader reads `firstChunkSize` (64 KB) and only asks for more when the
 * parser still expects data — when padding hides the segments it stops early
 * and silently reports "no EXIF". Passing one contiguous buffer removes that
 * heuristic entirely. Because we slice first, the buffer stays bounded: memory
 * is capped by the window, never by the file size.
 *
 * (Note: exifr's `chunked: false` option means exactly the opposite of what
 * its name suggests — "do not read beyond firstChunkSize" — so it is never
 * passed here.)
 */
export const EXIF_SCAN_WINDOWS = [64 * 1024, 512 * 1024] as const;

function coordinateNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function validCoords(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const latNum = coordinateNumber(lat);
  const lngNum = coordinateNumber(lng);
  if (
    latNum === undefined ||
    lngNum === undefined ||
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
function dmsToDecimal(value: unknown, ref: unknown): number | undefined {
  const negative = typeof ref === "string" && /^[SW]/i.test(ref.trim());
  const rawNegative =
    typeof value === "number"
      ? value < 0
      : Array.isArray(value) && value.length > 0
        ? (coordinateNumber(value[0]) ?? 0) < 0
        : typeof value === "string"
          ? /^\s*-/.test(value)
          : false;
  const sign = negative || rawNegative ? -1 : 1;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.abs(value) <= 180 ? sign * Math.abs(value) : undefined;
  }
  if (Array.isArray(value) && value.length >= 2) {
    const parts = value.map((part) => coordinateNumber(part));
    if (parts.every((part) => part !== undefined)) {
      const [deg = 0, min = 0, sec = 0] = parts as number[];
      return sign * (Math.abs(deg) + Math.abs(min) / 60 + Math.abs(sec) / 3600);
    }
  }
  if (typeof value === "string" && coordinateNumber(value) === undefined) {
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
 * Options used by the wide passes: everything GPS or metadata lives in.
 * `ifd0` is omitted on purpose — exifr cannot disable it, and its typings only
 * accept a `FormatOptions` object there (not `true`).
 */
const DEEP_PARSE_OPTIONS = {
  tiff: true,
  exif: true,
  gps: true,
  interop: true,
  xmp: true,
  icc: false,
  iptc: false,
  jfif: false,
  translateKeys: true,
  translateValues: true,
  reviveValues: true,
  mergeOutput: true,
  sanitize: false,
};

type Gps = { lat: number; lng: number };
type ScanResult = { gps: Gps | null; meta: Record<string, unknown> | undefined };

/** Pull coordinates out of a parsed block, falling back to raw DMS tags. */
function gpsFromMeta(meta: Record<string, unknown> | undefined): Gps | null {
  if (!meta) return null;
  const direct = validCoords(meta.latitude, meta.longitude);
  if (direct) return direct;
  const latRef = typeof meta.GPSLatitudeRef === "string" ? meta.GPSLatitudeRef : "";
  const lngRef =
    typeof meta.GPSLongitudeRef === "string" ? meta.GPSLongitudeRef : "";
  const lat = dmsToDecimal(meta.GPSLatitude, latRef);
  const lng = dmsToDecimal(meta.GPSLongitude, lngRef);
  if (lat === undefined || lng === undefined) return null;
  return validCoords(lat, lng);
}

async function gpsOnly(file: File): Promise<Gps | null> {
  try {
    const quick = await exifr.gps(file);
    return validCoords(quick?.latitude, quick?.longitude);
  } catch {
    return null;
  }
}

/**
 * @param needMeta when true the caller wants timestamp / camera fields, so the
 * windowed parse runs first (one pass yields both GPS and metadata). When
 * false — the common GPS-only triage path — the cheap `exifr.gps()` pass gets
 * first refusal and most photos never touch the wide parser at all.
 */
async function scanPhoto(
  file: File,
  { needMeta = false }: { needMeta?: boolean } = {},
): Promise<ScanResult> {
  if (!needMeta) {
    const coords = await gpsOnly(file);
    if (coords) return { gps: coords, meta: undefined };
  }

  // Hand exifr one contiguous, bounded buffer per window. Keep the fullest
  // metadata block: a narrow window may expose the timestamp while a wider one
  // exposes the GPS IFD behind camera padding. Small files have no second window.
  let bestMeta: Record<string, unknown> | undefined;
  for (const windowBytes of EXIF_SCAN_WINDOWS) {
    if (windowBytes >= file.size && bestMeta) break;
    let meta: Record<string, unknown> | undefined;
    try {
      const slice = file.slice(0, Math.min(windowBytes, file.size));
      const buffer = new Uint8Array(await slice.arrayBuffer());
      meta = (await exifr.parse(buffer, DEEP_PARSE_OPTIONS)) as
        | Record<string, unknown>
        | undefined;
    } catch {
      continue;
    }
    if (meta && (!bestMeta || Object.keys(meta).length > Object.keys(bestMeta).length)) {
      bestMeta = meta;
    }
    const gps = gpsFromMeta(meta);
    if (gps) return { gps, meta: bestMeta };
  }

  // Nothing parsed from a bounded window (truncated / exotic container). A
  // metadata caller still deserves the coordinates the quick pass can see.
  if (needMeta) {
    const coords = await gpsOnly(file);
    if (coords) return { gps: coords, meta: bestMeta };
  }

  return { gps: null, meta: bestMeta };
}

/** Timestamp + camera metadata; timestamp falls back to file.lastModified. */
export async function extractPhotoMeta(
  file: File,
  options: { timestampOffsetHours?: number } = {},
): Promise<PhotoExif> {
  const { gps, meta } = await scanPhoto(file, { needMeta: true });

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
