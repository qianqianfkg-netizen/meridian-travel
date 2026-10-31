import { NextRequest, NextResponse } from "next/server";
import {
  PASSCODE_COOKIE,
  PASSCODE_HEADER,
  PASSCODE_MAX_AGE,
  configuredPasscode,
  constantTimeEqual,
  isSessionTokenValid,
  passcodeSessionToken,
} from "@/lib/auth/passcode";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const noStore = { "Cache-Control": "no-store" } as const;

function payload(required: boolean, unlocked: boolean) {
  return { required, unlocked };
}

/**
 * GET /api/auth/passcode
 * → { required: boolean, unlocked: boolean }
 *
 * When `APP_ACCESS_PASSCODE` is unset this reports `{ required: false,
 * unlocked: true }` and the UI never renders the lock badge.
 */
export async function GET(request: NextRequest) {
  const passcode = configuredPasscode();
  if (!passcode) {
    return NextResponse.json(payload(false, true), { headers: noStore });
  }

  const headerPasscode = request.headers.get(PASSCODE_HEADER)?.trim() ?? "";
  const headerValid =
    headerPasscode.length > 0 && constantTimeEqual(headerPasscode, passcode);
  const cookieValid = await isSessionTokenValid(
    request.cookies.get(PASSCODE_COOKIE)?.value,
    passcode,
  );

  return NextResponse.json(payload(true, headerValid || cookieValid), {
    headers: noStore,
  });
}

/**
 * POST /api/auth/passcode
 * body: { passcode: string }
 *
 * Constant-time comparison; on success sets the 30-day HttpOnly session
 * cookie. The raw passcode is never returned or persisted in the browser.
 */
export async function POST(request: NextRequest) {
  const passcode = configuredPasscode();
  if (!passcode) {
    return NextResponse.json(
      { ...payload(false, true), ok: true },
      { headers: noStore },
    );
  }

  const limited = enforceRateLimit(request, {
    scope: "passcode",
    limit: 10,
    message: "口令尝试过于频繁，请 1 分钟后再试",
  });
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as
    | { passcode?: unknown }
    | null;
  const candidate =
    typeof body?.passcode === "string" ? body.passcode.trim() : "";

  if (!candidate || !constantTimeEqual(candidate, passcode)) {
    return NextResponse.json(
      {
        error: "INVALID_PASSCODE",
        message: "口令不正确，请检查后重试",
      },
      { status: 401, headers: noStore },
    );
  }

  const token = await passcodeSessionToken(passcode);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const secure =
    request.nextUrl.protocol === "https:" || forwardedProto === "https";

  const response = NextResponse.json(
    { ...payload(true, true), ok: true },
    { headers: noStore },
  );
  response.cookies.set({
    name: PASSCODE_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: PASSCODE_MAX_AGE,
  });
  return response;
}

/**
 * DELETE /api/auth/passcode — clears the session cookie ("lock this device").
 * Not part of the minimum contract, but handy for shared laptops and tests.
 */
export async function DELETE(request: NextRequest) {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const secure =
    request.nextUrl.protocol === "https:" || forwardedProto === "https";
  const response = NextResponse.json(
    { ...payload(configuredPasscode().length > 0, false), ok: true },
    { headers: noStore },
  );
  response.cookies.set({
    name: PASSCODE_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
  return response;
}
