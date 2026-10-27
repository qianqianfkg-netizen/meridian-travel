import { NextResponse } from "next/server";
import { clientIpFromHeaders, isLoopbackIp } from "@/lib/auth/passcode";

/**
 * Tiny in-memory sliding-window rate limiter.
 *
 * Scope is intentionally process-local (no Redis, zero cost): good enough to
 * stop a stranger or crawler from hammering the public inner-test deployment.
 * On serverless platforms each warm instance keeps its own window, which is an
 * acceptable trade-off for a friends-only beta.
 */

const DEFAULT_LIMIT_PER_MIN = 20;
const DEFAULT_WINDOW_MS = 60_000;
const MAX_BUCKETS = 5_000;

type Bucket = number[];

const buckets = new Map<string, Bucket>();
let tick = 0;

export type RateLimitOptions = {
  /** Requests allowed inside the window. Defaults to API_RATE_LIMIT_PER_MIN. */
  limit?: number;
  /** Window size in ms. Defaults to 60_000. */
  windowMs?: number;
  /** Namespace so auth attempts and AI generation do not share a bucket. */
  scope?: string;
  /** Optional 429 message override (e.g. passcode attempts). */
  message?: string;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the oldest hit leaves the window. */
  retryAfterSeconds: number;
  resetAt: number;
  ip: string;
  relaxed: boolean;
};

export function configuredRateLimit(): number {
  const raw = Number(process.env.API_RATE_LIMIT_PER_MIN);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_LIMIT_PER_MIN;
  return Math.max(1, Math.floor(raw));
}

/**
 * Local loopback and explicit test runs are relaxed so the 204-case E2E suite
 * never trips the limiter. Remote traffic (including spoofed X-Forwarded-For
 * in the security suite) is still enforced.
 */
export function isRateLimitRelaxed(ip: string): boolean {
  return (
    isLoopbackIp(ip) ||
    process.env.NODE_ENV === "test" ||
    process.env.MERIDIAN_E2E_RELAX_RATE_LIMIT === "1"
  );
}

function prune(now: number, windowMs: number) {
  for (const [key, hits] of buckets) {
    const fresh = hits.filter((stamp) => stamp > now - windowMs);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, fresh);
  }
}

export function consumeRateLimit(
  request: Request,
  options: RateLimitOptions = {},
): RateLimitResult {
  const ip = clientIpFromHeaders(request.headers);
  const limit = options.limit ?? configuredRateLimit();
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const relaxed = isRateLimitRelaxed(ip);
  const now = Date.now();

  if (relaxed) {
    return {
      allowed: true,
      limit,
      remaining: limit,
      retryAfterSeconds: 0,
      resetAt: now + windowMs,
      ip,
      relaxed,
    };
  }

  tick += 1;
  if (tick % 250 === 0 || buckets.size > MAX_BUCKETS) {
    prune(now, windowMs);
  }

  const key = `${options.scope ?? "ai"}:${ip}`;
  const hits = (buckets.get(key) ?? []).filter((stamp) => stamp > now - windowMs);

  if (hits.length >= limit) {
    const oldest = hits[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    buckets.set(key, hits);
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
      resetAt: oldest + windowMs,
      ip,
      relaxed,
    };
  }

  hits.push(now);
  buckets.set(key, hits);
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - hits.length),
    retryAfterSeconds: 0,
    resetAt: now + windowMs,
    ip,
    relaxed,
  };
}

/**
 * Returns a ready-to-return 429 response, or `null` when the request may pass.
 *
 * Usage:
 *   const limited = enforceRateLimit(request);
 *   if (limited) return limited;
 */
export function enforceRateLimit(
  request: Request,
  options: RateLimitOptions = {},
): NextResponse | null {
  const result = consumeRateLimit(request, options);
  if (result.allowed) return null;

  return NextResponse.json(
    {
      error: "RATE_LIMITED",
      code: "RATE_LIMITED",
      message:
        options.message ??
        `请求太频繁，请稍后再试（AI 接口每 IP 每分钟上限 ${result.limit} 次）`,
      retryAfter: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
      },
    },
  );
}

/** Test/ops helper — never exposed over HTTP. */
export function resetRateLimitStore() {
  buckets.clear();
  tick = 0;
}
