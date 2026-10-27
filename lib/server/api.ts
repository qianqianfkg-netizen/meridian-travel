import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

export function handleError(error: unknown) {
  if (error instanceof ZodError) {
    return fail("数据结构校验失败", 422, error.flatten());
  }
  console.error("[api]", error);
  const message = error instanceof Error ? error.message : "未知错误";
  return fail(message, 500);
}
