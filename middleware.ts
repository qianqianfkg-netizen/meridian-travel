import { NextRequest, NextResponse } from "next/server";
import {
  PASSCODE_COOKIE,
  PASSCODE_HEADER,
  configuredPasscode,
  constantTimeEqual,
  isSessionTokenValid,
} from "@/lib/auth/passcode";

/**
 * Inner-test passcode gate.
 *
 * NON-NEGOTIABLE: when `APP_ACCESS_PASSCODE` is unset or empty every request
 * is allowed through untouched. That keeps local development and the existing
 * 204-case E2E suite 100% green without any test changes.
 */
const AI_PATH_PATTERNS = [
  /^\/api\/briefing\/?$/,
  /^\/api\/atoms(?:\/|$)/,
  /^\/api\/ocr(?:\/|$)/,
  /^\/api\/ai\/test\/?$/,
] as const;

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function needsPasscode(pathname: string, method: string): boolean {
  if (AI_PATH_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return true;
  }
  // Trip writes (POST/DELETE /api/trips and nested updates) touch the cloud
  // store and therefore require the passcode.
  if (pathname === "/api/trips" || pathname.startsWith("/api/trips/")) {
    return WRITE_METHODS.has(method);
  }
  // Runtime AI key configuration can burn quota / mutate the server, so its
  // write verbs are gated too.
  if (pathname === "/api/ai/config" && WRITE_METHODS.has(method)) {
    return true;
  }
  return false;
}

function passcodeResponse() {
  return NextResponse.json(
    {
      error: "PASSCODE_REQUIRED",
      message: "请输入内测邀请口令以解锁 AI 与云端功能",
    },
    {
      status: 401,
      headers: {
        "Cache-Control": "no-store",
        "WWW-Authenticate": 'Passcode realm="terramind"',
      },
    },
  );
}

export async function middleware(request: NextRequest) {
  // Fail-open by design: no configured passcode means no gate at all.
  const passcode = configuredPasscode();
  if (!passcode) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (!needsPasscode(pathname, request.method)) return NextResponse.next();

  const headerPasscode = request.headers.get(PASSCODE_HEADER)?.trim() ?? "";
  if (headerPasscode && constantTimeEqual(headerPasscode, passcode)) {
    return NextResponse.next();
  }

  const session = request.cookies.get(PASSCODE_COOKIE)?.value;
  if (await isSessionTokenValid(session, passcode)) {
    return NextResponse.next();
  }

  return passcodeResponse();
}

export const config = {
  matcher: ["/api/:path*"],
};
