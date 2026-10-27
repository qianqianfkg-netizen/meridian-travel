/**
 * Lightweight inner-test passcode primitives.
 *
 * This module is intentionally dependency-free and Edge-runtime safe: the
 * middleware imports it, so only Web Crypto / TextEncoder primitives are used.
 *
 * Contract:
 *   - `APP_ACCESS_PASSCODE` unset / empty  → protection disabled, 100% allow.
 *   - `APP_ACCESS_PASSCODE` set            → AI + write APIs require either
 *     the `terramind_passcode_session` HttpOnly cookie or a matching
 *     `x-access-passcode` request header.
 */

export const PASSCODE_COOKIE = "terramind_passcode_session";
export const PASSCODE_HEADER = "x-access-passcode";

/** 30 days, in seconds. */
export const PASSCODE_MAX_AGE = 60 * 60 * 24 * 30;

const SESSION_SALT = "terramind::passcode::v1::";

export function configuredPasscode(): string {
  return (process.env.APP_ACCESS_PASSCODE ?? "").trim();
}

export function passcodeRequired(): boolean {
  return configuredPasscode().length > 0;
}

/**
 * Constant-time string comparison. Length differences are folded into the
 * accumulator instead of short-circuiting, so timing does not leak length.
 */
export function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let index = 0; index < length; index += 1) {
    diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return diff === 0;
}

/**
 * Deterministic session token derived from the passcode. The raw passcode is
 * never stored in the browser; only this SHA-256 digest is set as a cookie.
 */
export async function passcodeSessionToken(passcode: string): Promise<string> {
  const data = new TextEncoder().encode(`${SESSION_SALT}${passcode}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function isSessionTokenValid(
  token: string | undefined | null,
  passcode: string,
): Promise<boolean> {
  if (!token || !passcode) return false;
  return constantTimeEqual(token, await passcodeSessionToken(passcode));
}

export function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rest] = part.split("=");
    if (rawName?.trim() === name) {
      return rest.join("=").trim();
    }
  }
  return undefined;
}

/**
 * Best-effort client IP, in the same precedence Vercel/Cloudflare use.
 * Returns loopback when no forwarding headers are present.
 */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    "127.0.0.1"
  );
}

export function isLoopbackIp(ip: string): boolean {
  const normalised = ip.trim().toLowerCase();
  return (
    normalised === "127.0.0.1" ||
    normalised === "::1" ||
    normalised === "::ffff:127.0.0.1" ||
    normalised === "localhost" ||
    normalised.startsWith("127.")
  );
}
