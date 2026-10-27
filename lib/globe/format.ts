/** Date / coordinate formatting that preserves the camera's wall clock. */

export function datePart(value?: string): string | undefined {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

export function timePart(value?: string): string | undefined {
  if (!value) return undefined;
  const match = /T(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}` : undefined;
}

/** 2026.02.20 */
export function formatDateShort(value?: string): string {
  const date = datePart(value);
  return date ? date.replaceAll("-", ".") : "未知日期";
}

/** 2026.02.20 08:12 */
export function formatDateTime(value?: string): string {
  if (!value) return "未知时间";
  const date = datePart(value);
  if (!date) return value.slice(0, 16);
  const time = timePart(value);
  return `${date.replaceAll("-", ".")}${time ? ` ${time}` : ""}`;
}

/** 2026.02.20 – 2026.02.22 */
export function formatDateRange(from?: string, to?: string): string {
  const start = datePart(from);
  const end = datePart(to);
  if (!start && !end) return "日期未知";
  if (!end || start === end) return formatDateShort(from);
  return `${formatDateShort(from)} – ${formatDateShort(to)}`;
}

export function formatCoordinates(lat: number, lng: number, digits = 5): string {
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(digits)}°${latDir} · ${Math.abs(lng).toFixed(digits)}°${lngDir}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
