import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { aiErrorMessage } from "@/lib/server/llm";
import { LlmNotConfiguredError, LlmParseError, LlmRequestError } from "@/lib/server/llm";

export function aiErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "数据结构校验失败", code: "VALIDATION_FAILED", details: error.flatten() },
      { status: 422 },
    );
  }
  const info = aiErrorMessage(error);
  let status = 500;
  if (error instanceof LlmNotConfiguredError) status = 503;
  if (error instanceof LlmRequestError) {
    status = error.status === 401 || error.status === 403 ? 502 : 502;
    if (error.message.toLowerCase().includes("timeout")) status = 504;
  }
  if (error instanceof LlmParseError) status = 502;
  return NextResponse.json({ error: info.message, code: info.code }, { status });
}

export function aiSuccess<T>(data: T) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
