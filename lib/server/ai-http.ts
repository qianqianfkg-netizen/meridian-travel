import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  aiErrorMessage,
  LlmNotConfiguredError,
  LlmParseError,
  LlmRequestError,
  LlmTruncatedError,
} from "@/lib/server/llm";

type ErrorStage =
  | "Config"
  | "Auth/Model"
  | "Timeout"
  | "Rate Limit"
  | "JSON Parse"
  | "Schema"
  | "Upstream"
  | "Unknown";

function classify(error: unknown): {
  status: number;
  stage: ErrorStage;
  code?: string;
} {
  if (error instanceof ZodError) {
    return { status: 422, stage: "Schema", code: "VALIDATION_FAILED" };
  }
  if (error instanceof LlmNotConfiguredError) {
    return { status: 503, stage: "Config", code: error.code };
  }
  if (error instanceof LlmTruncatedError) {
    return { status: 502, stage: "JSON Parse", code: error.code };
  }
  if (error instanceof LlmParseError) {
    return { status: 502, stage: "JSON Parse", code: error.code };
  }
  if (error instanceof LlmRequestError) {
    if (error.message.toLowerCase().includes("timeout")) {
      return { status: 504, stage: "Timeout", code: "AI_TIMEOUT" };
    }
    if (error.status === 401 || error.status === 403) {
      return { status: 502, stage: "Auth/Model", code: "AI_AUTH_FAILED" };
    }
    if (error.status === 429) {
      return { status: 502, stage: "Rate Limit", code: "AI_RATE_LIMITED" };
    }
    if (error.status === 400 || error.status === 422) {
      return { status: 502, stage: "Auth/Model", code: "AI_BAD_REQUEST" };
    }
    return { status: 502, stage: "Upstream", code: "AI_REQUEST_FAILED" };
  }
  return { status: 500, stage: "Unknown" };
}

export function aiErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "数据结构校验失败",
        code: "VALIDATION_FAILED",
        stage: "Schema",
        details: error.flatten(),
      },
      { status: 422 },
    );
  }
  const info = aiErrorMessage(error);
  const { status, stage, code } = classify(error);
  return NextResponse.json(
    {
      error: info.message,
      code: code ?? info.code ?? "AI_UNKNOWN",
      stage,
    },
    { status },
  );
}

export function aiSuccess<T>(data: T) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
