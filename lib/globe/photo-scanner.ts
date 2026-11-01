import exifr from "exifr";
import type { PhotoRecord } from "@/types/schema";
import type { ScanStats } from "@/types/globe";

/** Extensions we accept from folders / drag-drop. */
export const SUPPORTED_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
] as const;

/**
 * Step 1 only reads the first 64 KB of each file. GPS / DateTimeOriginal live
 * in the EXIF APP1 block at the head of a JPEG, so thousands of files can be
 * triaged without decoding a single pixel.
 */
export const HEADER_SCAN_BYTES = 64 * 1024;
export const THUMB_SIZE = 240;
export const THUMB_QUALITY = 0.72;
/** Decode directly to a small bitmap; avoids 6 × 50MP RGBA spikes. */
export const THUMB_DECODE_MAX = 720;
export const DISPLAY_MAX = 1280;
export const DISPLAY_QUALITY = 0.8;
export const MAX_FILE_BYTES = 80 * 1024 * 1024;

/** Strictly bounded queues: thumbnails and previews never exceed 6. */
export const THUMBNAIL_CONCURRENCY = 6;
export const HEADER_CONCURRENCY = 12;
export const PREVIEW_CONCURRENCY = 3;
/** Only the first N frames of each administrative album get a 1280px preview. */
export const MAX_PREVIEWS_PER_ALBUM = 8;
/** Hard global budget so even thousands of one-photo "albums" cannot fill quota. */
export const MAX_TOTAL_PREVIEWS = 512;

export type ImportFailureReason = "no-gps" | "decode" | "too-large" | "unsupported";

export type ImportFailure = {
  file: string;
  reason: ImportFailureReason;
};

/** A camera photo without GPS, waiting for manual / same-day placement. */
export type PendingCameraPhoto = {
  fingerprint: string;
  fileName: string;
  fileSize: number;
  lastModified: number;
  takenAt?: string;
  camera?: string;
  width?: number;
  height?: number;
  place?: string;
  /** 240px thumb so the pending drawer can preview it. */
  thumb: Blob;
  /** Memory only — never persisted; kept for previews in this session. */
  file: File;
};

export type ImportedPhoto = {
  photo: PhotoRecord;
  /** 240 × 240 WebP/JPEG — the only image persisted for every photo. */
  thumb: Blob;
  /**
   * Optional 1280px preview. Only representative frames of an album get one;
   * the rest read the original File in-session, keeping IndexedDB small.
   */
  display?: Blob;
  /** Kept in memory only; never uploaded or persisted. */
  file: File;
};

export type ScanProgress = {
  phase: "header" | "thumbnail" | "preview" | "done";
  /** Progress within the current phase (not total files scanned). */
  current: number;
  total: number;
  stats: ScanStats;
  label: string;
};

export type ScanResult = {
  photos: ImportedPhoto[];
  failures: ImportFailure[];
  stats: ScanStats;
  /** Files that were hidden / system metadata / unsupported. */
  skippedFiles: string[];
  /** Number of GPS-bearing files that survived the 64 KB header triage. */
  locatedFiles: number;
  /** No-GPS camera photos, ready for same-day borrowing / manual placement. */
  pending: PendingCameraPhoto[];
};

export type PreviewProgress = {
  current: number;
  total: number;
  failed: number;
};

export type DisplayPreviewResult = {
  displays: Map<string, Blob>;
  failed: number;
};

const HIDDEN_NAMES = new Set([
  "thumbs.db",
  "desktop.ini",
  ".ds_store",
  "icon\r",
]);

const EXIF_PICK = [
  "latitude",
  "longitude",
  "GPSLatitude",
  "GPSLongitude",
  "GPSLatitudeRef",
  "GPSLongitudeRef",
  "DateTimeOriginal",
  "CreateDate",
  "Make",
  "Model",
  "ImageWidth",
  "ImageHeight",
  "ExifImageWidth",
  "ExifImageHeight",
  "Orientation",
] as const;

export function extensionOf(name: string): string {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index + 1).toLowerCase() : "";
}

export function isSupportedFile(file: File): boolean {
  const ext = extensionOf(file.name);
  if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) return true;
  return file.type.startsWith("image/") && !ext;
}

export function isHiddenFile(file: File): boolean {
  const name = file.name;
  if (!name || name.startsWith(".")) return true;
  if (HIDDEN_NAMES.has(name.toLowerCase())) return true;
  const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (path) {
    const segments = path.split("/");
    if (segments.some((segment) => segment.startsWith(".") || segment === "__MACOSX")) {
      return true;
    }
  }
  return false;
}

export function photoFingerprint(file: File): string {
  const input = `${file.name}|${file.size}|${file.lastModified}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `g${(hash >>> 0).toString(36)}${file.size.toString(36)}`;
}

export function placeHintFromFileName(name: string): string | undefined {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/^(img|dsc|dscf|pxl|mg|dji|gopr|vid)[-_ ]?\d+/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!base || /^\d+$/.test(base)) return undefined;
  return base.slice(0, 48);
}

/**
 * EXIF has no timezone. Keep the camera's wall clock and attach the local
 * offset so a photo taken at 08:12 still reads 08:12 after storage.
 */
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

/** Convert EXIF DMS (degrees/minutes/seconds) to a signed decimal degree. */
function dmsToDecimal(value: unknown, ref: unknown): number | undefined {
  const negative = typeof ref === "string" && /^[SW]/i.test(ref.trim());
  const sign = negative ? -1 : 1;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.abs(value) <= 180 ? sign * Math.abs(value) : undefined;
  }
  if (Array.isArray(value) && value.length >= 2) {
    const parts = value.map((part) => Number(part));
    if (parts.every((part) => Number.isFinite(part))) {
      const [deg = 0, min = 0, sec = 0] = parts;
      const decimal = Math.abs(deg) + min / 60 + sec / 3600;
      return sign * decimal;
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

function coordinatesFromMeta(
  meta: Record<string, unknown> | undefined,
): { lat: number; lng: number } | null {
  if (!meta) return null;
  const directLat = Number(meta.latitude);
  const directLng = Number(meta.longitude);
  if (
    Number.isFinite(directLat) &&
    Number.isFinite(directLng) &&
    Math.abs(directLat) <= 90 &&
    Math.abs(directLng) <= 180 &&
    !(Math.abs(directLat) < 0.0001 && Math.abs(directLng) < 0.0001)
  ) {
    return { lat: directLat, lng: directLng };
  }
  const lat = dmsToDecimal(meta.GPSLatitude, meta.GPSLatitudeRef);
  const lng = dmsToDecimal(meta.GPSLongitude, meta.GPSLongitudeRef);
  if (
    lat !== undefined &&
    lng !== undefined &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    return { lat, lng };
  }
  return null;
}

function formatExifDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return localIsoString(value);
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return localIsoString(parsed);
  }
  return undefined;
}

/**
 * Yield the main thread after each batch. `requestAnimationFrame` is the
 * primary path (keeps the progress bar / globe at 60 fps); the timeout is a
 * safety net for background tabs where rAF is throttled or suspended.
 */
export function yieldToMainThread(): Promise<void> {
  if (typeof requestAnimationFrame !== "function") {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      resolve();
    };
    requestAnimationFrame(finish);
    timer = setTimeout(finish, 50);
  });
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  // Explicitly drop the backing store before the next decode in the queue.
  canvas.width = 0;
  canvas.height = 0;
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, quality),
  );
  if (blob) return blob;
  const fallback = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  if (!fallback) throw new Error("图片编码失败");
  return fallback;
}

async function decodeBitmap(
  file: File,
  decode: { width?: number; height?: number; maxEdge?: number } = {},
): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    const options: ImageBitmapOptions = { imageOrientation: "from-image" };
    // Resize while decoding (not after): Chrome then never materialises the
    // full-resolution RGBA surface for a 50 MP photo.
    const maxEdge = decode.maxEdge ?? THUMB_DECODE_MAX;
    if (decode.width && decode.height) {
      // Never upscale a small source just to hit the decode cap.
      if (decode.width >= decode.height) {
        options.resizeWidth = Math.min(maxEdge, decode.width);
      } else {
        options.resizeHeight = Math.min(maxEdge, decode.height);
      }
    } else if (decode.width) {
      options.resizeWidth = Math.min(decode.width, maxEdge);
    } else if (decode.height) {
      options.resizeHeight = Math.min(decode.height, maxEdge);
    } else {
      options.resizeWidth = maxEdge;
    }
    try {
      return await createImageBitmap(file, options);
    } catch (error) {
      // Older engines may not support resize* options. Retry without them so
      // the import still works; memory is bounded on modern Chrome anyway.
      if (options.resizeWidth || options.resizeHeight) {
        return createImageBitmap(file, { imageOrientation: "from-image" });
      }
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("decode failed"));
      element.src = url;
    });
    return await createImageBitmap(image);
  } finally {
    // Always release the blob URL, even when createImageBitmap throws.
    URL.revokeObjectURL(url);
  }
}

function drawCover(
  context: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  size: number,
) {
  const scale = Math.max(size / bitmap.width, size / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    bitmap,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height,
  );
}

function drawPlaceholder(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
) {
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#24322e");
  gradient.addColorStop(0.55, "#16201d");
  gradient.addColorStop(1, "#0a1210");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "rgba(224,122,95,.38)";
  context.lineWidth = 2;
  for (let index = 0; index < 5; index += 1) {
    context.beginPath();
    context.arc(width * 0.5, height * 0.5, width * (0.08 + index * 0.08), 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = "rgba(255,255,255,.72)";
  context.font = `600 ${Math.max(11, Math.round(width * 0.045))}px ui-monospace, monospace`;
  context.textAlign = "center";
  context.fillText(label.slice(0, 28), width / 2, height * 0.88);
}

async function makeThumbBlob(
  file: File,
  widthHint?: number,
  heightHint?: number,
): Promise<{
  thumb: Blob;
  width?: number;
  height?: number;
}> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decodeBitmap(
      file,
      {
        width: widthHint,
        height: heightHint,
        maxEdge: THUMB_DECODE_MAX,
      },
    );
  } catch {
    // HEIC (or any engine without a decoder) still keeps its GPS bubble,
    // decorated with a locally-drawn poster instead of a broken image.
    bitmap = null;
  }
  const canvas = createCanvas(THUMB_SIZE, THUMB_SIZE);
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 不可用");
    if (bitmap) drawCover(context, bitmap, THUMB_SIZE);
    else drawPlaceholder(context, THUMB_SIZE, THUMB_SIZE, file.name);
    return {
      thumb: await canvasToBlob(canvas, "image/webp", THUMB_QUALITY),
      width: bitmap?.width,
      height: bitmap?.height,
    };
  } finally {
    bitmap?.close();
    releaseCanvas(canvas);
  }
}

async function makeDisplayBlob(
  file: File,
  widthHint?: number,
  heightHint?: number,
): Promise<Blob> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decodeBitmap(
      file,
      {
        width: widthHint,
        height: heightHint,
        maxEdge: DISPLAY_MAX,
      },
    );
  } catch {
    bitmap = null;
  }
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (!bitmap) {
      canvas = createCanvas(960, 640);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 不可用");
      drawPlaceholder(context, 960, 640, file.name);
    } else {
      const scale = Math.min(1, DISPLAY_MAX / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      canvas = createCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 不可用");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, width, height);
    }
    return await canvasToBlob(canvas, "image/webp", DISPLAY_QUALITY);
  } finally {
    bitmap?.close();
    if (canvas) releaseCanvas(canvas);
  }
}

/* ------------------------------------------------------------------ */
/* Step 1 — 64 KB EXIF header triage                                   */
/* ------------------------------------------------------------------ */

type LocatedFile = {
  file: File;
  lat: number;
  lng: number;
  takenAt?: string;
  camera?: string;
  width?: number;
  height?: number;
  fingerprint: string;
  placement?: "auto-day" | "manual";
};

type PendingMeta = {
  file: File;
  fileName: string;
  fileSize: number;
  lastModified: number;
  fingerprint: string;
  takenAt?: string;
  camera?: string;
  width?: number;
  height?: number;
  place?: string;
};

type HeaderResult =
  | { kind: "located"; value: LocatedFile }
  | { kind: "no-gps"; value: PendingMeta }
  | { kind: "failed"; file: string; reason: ImportFailureReason };

async function parseExifSlice(
  blob: Blob,
): Promise<Record<string, unknown> | undefined> {
  try {
    return (await exifr.parse(blob, {
      gps: true,
      xmp: true,
      tiff: true,
      exif: true,
      interop: true,
      translateValues: true,
      reviveValues: true,
      // Tokenise our own bounded slice in one go; exifr's chunked Blob reader
      // stops at the first 64 KB and misses EXIF blocks placed after padding.
      chunked: false,
      pick: [...EXIF_PICK],
    } as unknown as Parameters<typeof exifr.parse>[1])) as
      | Record<string, unknown>
      | undefined;
  } catch {
    return undefined;
  }
}

async function readHeaderMeta(
  file: File,
): Promise<Record<string, unknown> | undefined> {
  // First pass: 64 KB EXIF APP1 block. Cameras write GPS/time here.
  const header = await parseExifSlice(file.slice(0, HEADER_SCAN_BYTES));
  if (header && coordinatesFromMeta(header)) return header;
  // Second pass: some Sony/Canon/Nikon bodies and Lightroom XMP exports place
  // GPS later in the file. 512 KB is still cheap compared with a full decode.
  const larger = await parseExifSlice(file.slice(0, 512 * 1024));
  return larger ?? header;
}

async function analyzeHeader(file: File): Promise<HeaderResult> {
  if (file.size > MAX_FILE_BYTES) {
    return { kind: "failed", file: file.name, reason: "too-large" };
  }
  const meta = await readHeaderMeta(file);
  const takenAt =
    formatExifDate(meta?.DateTimeOriginal) ??
    formatExifDate(meta?.CreateDate) ??
    (file.lastModified ? localIsoString(new Date(file.lastModified)) : undefined);
  const make = typeof meta?.Make === "string" ? meta.Make.trim() : "";
  const model = typeof meta?.Model === "string" ? meta.Model.trim() : "";
  const camera = [make, model].filter(Boolean).join(" ") || undefined;
  const width = Number(meta?.ExifImageWidth ?? meta?.ImageWidth ?? 0) || undefined;
  const height = Number(meta?.ExifImageHeight ?? meta?.ImageHeight ?? 0) || undefined;
  const fingerprint = photoFingerprint(file);

  const coords = coordinatesFromMeta(meta);
  if (!coords) {
    // Camera bodies often have no GPS at all — keep them for day-borrowing or
    // manual placement instead of silently dropping them.
    return {
      kind: "no-gps",
      value: {
        file,
        fileName: file.name,
        fileSize: file.size,
        lastModified: file.lastModified,
        fingerprint,
        takenAt,
        camera,
        width,
        height,
        place: placeHintFromFileName(file.name),
      },
    };
  }
  return {
    kind: "located",
    value: {
      file,
      lat: coords.lat,
      lng: coords.lng,
      takenAt,
      camera,
      width,
      height,
      fingerprint,
    },
  };
}

/**
 * Mechanism A — borrow coordinates from a GPS photo shot on the same day
 * (or within ±6 h). This is how a folder mixing phone + camera shots keeps the
 * camera frames on the globe.
 */
function borrowDayCoordinates(
  pending: PendingMeta[],
  located: LocatedFile[],
): { auto: LocatedFile[]; remaining: PendingMeta[] } {
  const donorTimes = located
    .filter((item) => item.takenAt)
    .map((item) => ({ item, time: Date.parse(item.takenAt!) }))
    .filter((entry) => Number.isFinite(entry.time));
  const auto: LocatedFile[] = [];
  const remaining: PendingMeta[] = [];
  for (const item of pending) {
    const time = item.takenAt ? Date.parse(item.takenAt) : NaN;
    if (!Number.isFinite(time)) {
      remaining.push(item);
      continue;
    }
    let best: { item: LocatedFile; delta: number } | null = null;
    for (const donor of donorTimes) {
      const delta = Math.abs(donor.time - time);
      const sameDay =
        new Date(donor.time).toDateString() === new Date(time).toDateString();
      if (!sameDay && delta > 6 * 3600_000) continue;
      if (!best || delta < best.delta) best = { item: donor.item, delta };
    }
    if (!best) {
      remaining.push(item);
      continue;
    }
    auto.push({
      file: item.file,
      lat: best.item.lat,
      lng: best.item.lng,
      takenAt: item.takenAt,
      camera: item.camera,
      width: item.width,
      height: item.height,
      fingerprint: item.fingerprint,
      placement: "auto-day",
    });
  }
  return { auto, remaining };
}

/* ------------------------------------------------------------------ */
/* Step 2 — bounded thumbnail queue with rAF yields                    */
/* ------------------------------------------------------------------ */

async function makePhoto(
  located: LocatedFile,
): Promise<{ photo: PhotoRecord; thumb: Blob }> {
  const made = await makeThumbBlob(
    located.file,
    located.width,
    located.height,
  );
  const photo: PhotoRecord = {
    id: located.fingerprint,
    fingerprint: located.fingerprint,
    fileName: located.file.name,
    fileSize: located.file.size,
    lastModified: located.file.lastModified,
    lat: located.lat,
    lng: located.lng,
    takenAt: located.takenAt,
    camera: located.camera,
    // Prefer the EXIF/original dimensions. `made.width` is the resized decode
    // surface (≤720px) and must not become the canonical photo size.
    width: located.width ?? made.width,
    height: located.height ?? made.height,
    place: placeHintFromFileName(located.file.name),
    thumbKey: `${located.fingerprint}:thumb`,
    displayKey: `${located.fingerprint}:display`,
    source: "local",
    demo: false,
    placement: located.placement,
  };
  return { photo, thumb: made.thumb };
}

export async function scanPhotoFiles(
  files: File[],
  options: {
    /** Hard-capped at THUMBNAIL_CONCURRENCY (6). */
    concurrency?: number;
    onProgress?: (progress: ScanProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<ScanResult> {
  const { onProgress, signal } = options;
  const thumbnailConcurrency = Math.max(
    1,
    Math.min(options.concurrency ?? THUMBNAIL_CONCURRENCY, THUMBNAIL_CONCURRENCY),
  );

  const candidates: File[] = [];
  const seen = new Set<string>();
  const skippedFiles: string[] = [];
  for (const file of files) {
    if (isHiddenFile(file) || !isSupportedFile(file)) {
      skippedFiles.push(file.name);
      continue;
    }
    const key = photoFingerprint(file);
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(file);
  }

  const stats: ScanStats = {
    scanned: 0,
    located: 0,
    ignored: 0,
    failed: 0,
    skipped: skippedFiles.length,
    added: 0,
    updated: 0,
  };
  const failures: ImportFailure[] = [];
  const located: LocatedFile[] = [];
  const pendingMeta: PendingMeta[] = [];

  function progress(
    phase: ScanProgress["phase"],
    current: number,
    total: number,
    label: string,
  ) {
    onProgress?.({
      phase,
      current,
      total,
      stats: { ...stats },
      label,
    });
  }

  /* ---------- STEP 1: header-only EXIF triage ---------- */
  const headerTotal = candidates.length;
  let headerDone = 0;
  for (let start = 0; start < candidates.length; start += HEADER_CONCURRENCY) {
    if (signal?.aborted) break;
    const batch = candidates.slice(start, start + HEADER_CONCURRENCY);
    const results = await Promise.all(batch.map((file) => analyzeHeader(file)));
    for (const result of results) {
      stats.scanned += 1;
      if (result.kind === "located") {
        stats.located += 1;
        located.push(result.value);
      } else if (result.kind === "no-gps") {
        stats.ignored += 1;
        pendingMeta.push(result.value);
        failures.push({ file: result.value.fileName, reason: "no-gps" });
      } else {
        stats.failed += 1;
        failures.push({ file: result.file, reason: result.reason });
      }
    }
    headerDone += batch.length;
    progress(
      "header",
      headerDone,
      headerTotal,
      `读取 EXIF 头 · ${headerDone}/${headerTotal}`,
    );
    // Keep the progress bar and 3D globe alive between header batches.
    await yieldToMainThread();
  }
  // Mechanism A — camera frames without GPS inherit a same-day phone photo's
  // coordinates; the rest stay pending for manual placement.
  const borrowed = borrowDayCoordinates(pendingMeta, located);
  located.push(...borrowed.auto);
  const remainingPending = borrowed.remaining;

  candidates.length = 0;

  if (signal?.aborted) {
    progress("done", headerTotal, headerTotal, "扫描已取消");
    return {
      photos: [],
      failures,
      stats,
      skippedFiles,
      locatedFiles: located.length,
      pending: [],
    };
  }

  /* ---------- STEP 2: bounded 240px thumbnail queue ---------- */
  const photos: ImportedPhoto[] = [];
  const thumbTotal = located.length;
  let thumbDone = 0;
  for (let start = 0; start < located.length; start += thumbnailConcurrency) {
    if (signal?.aborted) break;
    const batch = located.slice(start, start + thumbnailConcurrency);
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const made = await makePhoto(item);
          return { ok: true as const, item, made };
        } catch {
          return { ok: false as const, item };
        }
      }),
    );
    for (const result of results) {
      if (result.ok) {
        photos.push({
          photo: result.made.photo,
          thumb: result.made.thumb,
          file: result.item.file,
        });
      } else {
        stats.failed += 1;
        failures.push({ file: result.item.file.name, reason: "decode" });
      }
    }
    thumbDone += batch.length;
    progress(
      "thumbnail",
      thumbDone,
      thumbTotal,
      `压缩 240px 缩略图 · ${thumbDone}/${thumbTotal}`,
    );
    await yieldToMainThread();
  }

  /* ---------- STEP 2b: thumbnails for still-pending camera photos ---------- */
  const pending: PendingCameraPhoto[] = [];
  const pendingTotal = remainingPending.length;
  let pendingDone = 0;
  for (let start = 0; start < remainingPending.length; start += thumbnailConcurrency) {
    if (signal?.aborted) break;
    const batch = remainingPending.slice(start, start + thumbnailConcurrency);
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const made = await makeThumbBlob(item.file, item.width, item.height);
          return { ok: true as const, item, thumb: made.thumb };
        } catch {
          return { ok: false as const, item };
        }
      }),
    );
    for (const result of results) {
      if (result.ok) {
        pending.push({ ...result.item, thumb: result.thumb });
      } else {
        stats.failed += 1;
        failures.push({ file: result.item.fileName, reason: "decode" });
      }
    }
    pendingDone += batch.length;
    progress(
      "thumbnail",
      pendingDone,
      pendingTotal,
      `压缩待落位相机照片 · ${pendingDone}/${pendingTotal}`,
    );
    await yieldToMainThread();
  }

  progress("done", headerTotal, headerTotal, "扫描完成");
  return {
    photos,
    failures,
    stats,
    skippedFiles,
    locatedFiles: located.length,
    pending,
  };
}

/* ------------------------------------------------------------------ */
/* Step 3 — 1280px previews for representative frames only             */
/* ------------------------------------------------------------------ */

/**
 * Generate 1280px previews for a small representative subset (at most
 * MAX_PREVIEWS_PER_ALBUM per administrative album). Uses the same strict
 * 6-wide queue and rAF yield as the thumbnail phase.
 */
export async function generateDisplayPreviews(
  items: Array<{ photo: PhotoRecord; file: File }>,
  options: {
    concurrency?: number;
    onProgress?: (progress: PreviewProgress) => void;
    signal?: AbortSignal;
  } = {},
): Promise<DisplayPreviewResult> {
  const concurrency = Math.max(
    1,
    Math.min(options.concurrency ?? PREVIEW_CONCURRENCY, PREVIEW_CONCURRENCY),
  );
  const displays = new Map<string, Blob>();
  let failed = 0;
  let done = 0;
  const total = items.length;

  for (let start = 0; start < items.length; start += concurrency) {
    if (options.signal?.aborted) break;
    const batch = items.slice(start, start + concurrency);
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const blob = await makeDisplayBlob(
            item.file,
            item.photo.width,
            item.photo.height,
          );
          return { id: item.photo.id, blob };
        } catch {
          return { id: item.photo.id, blob: null };
        }
      }),
    );
    for (const result of results) {
      if (result.blob) displays.set(result.id, result.blob);
      else failed += 1;
    }
    done += batch.length;
    options.onProgress?.({ current: done, total, failed });
    await yieldToMainThread();
  }

  return { displays, failed };
}

/* ------------------------------------------------------------------ */
/* Folder / drag-drop discovery                                        */
/* ------------------------------------------------------------------ */

function readFileEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

type DirectoryHandleWithEntries = FileSystemDirectoryHandle & {
  entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
};

function readAllEntries(
  reader: FileSystemDirectoryReader,
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const read = () => {
      reader.readEntries((entries) => {
        if (!entries.length) {
          resolve(all);
          return;
        }
        all.push(...entries);
        read();
      }, reject);
    };
    read();
  });
}

async function walkEntry(entry: FileSystemEntry, out: File[]): Promise<void> {
  if (entry.isFile) {
    try {
      const file = await readFileEntry(entry as FileSystemFileEntry);
      out.push(file);
    } catch {
      /* unreadable file — ignore */
    }
    return;
  }
  if (entry.isDirectory) {
    if (entry.name.startsWith(".") || entry.name === "__MACOSX") return;
    const entries = await readAllEntries(
      (entry as FileSystemDirectoryEntry).createReader(),
    );
    for (const child of entries) await walkEntry(child, out);
  }
}

/** Drag a folder / multiple files onto the canvas. */
export async function filesFromDataTransfer(
  transfer: DataTransfer,
): Promise<File[]> {
  const items = Array.from(transfer.items ?? []);
  const entries: FileSystemEntry[] = [];
  for (const item of items) {
    if (item.kind !== "file") continue;
    const entry =
      typeof item.webkitGetAsEntry === "function"
        ? item.webkitGetAsEntry()
        : null;
    if (entry) entries.push(entry);
  }
  const files: File[] = [];
  if (entries.length) {
    for (const entry of entries) await walkEntry(entry, files);
    return files.filter((file) => !isHiddenFile(file) && isSupportedFile(file));
  }
  return Array.from(transfer.files ?? []).filter(
    (file) => !isHiddenFile(file) && isSupportedFile(file),
  );
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as Window & { showDirectoryPicker?: unknown })
      .showDirectoryPicker === "function"
  );
}

/** Native "select folder" picker (Chromium). Returns null when cancelled. */
export async function pickDirectoryFiles(): Promise<File[] | null> {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options?: {
        mode?: "read" | "readwrite";
      }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (!picker) return null;
  try {
    const handle = await picker({ mode: "read" });
    const files: File[] = [];
    for await (const [name, child] of (handle as DirectoryHandleWithEntries).entries()) {
      if (name.startsWith(".") || name === "__MACOSX") continue;
      if (child.kind === "directory") {
        const nested = await collectDirectoryHandle(
          child as FileSystemDirectoryHandle,
        );
        files.push(...nested);
      } else {
        try {
          const file = await (child as FileSystemFileHandle).getFile();
          if (!isHiddenFile(file) && isSupportedFile(file)) files.push(file);
        } catch {
          /* ignore */
        }
      }
    }
    return files;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }
    throw error;
  }
}

async function collectDirectoryHandle(
  handle: FileSystemDirectoryHandle,
): Promise<File[]> {
  const files: File[] = [];
  for await (const [name, child] of (handle as DirectoryHandleWithEntries).entries()) {
    if (name.startsWith(".") || name === "__MACOSX") continue;
    if (child.kind === "directory") {
      files.push(...(await collectDirectoryHandle(child as FileSystemDirectoryHandle)));
    } else {
      try {
        const file = await (child as FileSystemFileHandle).getFile();
        if (!isHiddenFile(file) && isSupportedFile(file)) files.push(file);
      } catch {
        /* ignore */
      }
    }
  }
  return files;
}
