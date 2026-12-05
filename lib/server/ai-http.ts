import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AiConfigError } from "@/lib/server/ai-config";
import {
  aiErrorMessage,
  LlmDeadlineExceededError,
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
  if (error instanceof AiConfigError) {
    return { status: error.status, stage: "Config", code: error.code };
  }
  if (error instanceof LlmDeadlineExceededError) {
    return { status: 504, stage: "Timeout", code: error.code };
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

export type AiErrorPayload = {
  status: number;
  body: {
    error: string;
    code: string;
    stage: ErrorStage;
    details?: unknown;
  };
};

/**
 * Plain-object error envelope, reused by regular JSON responses and by the
 * streaming `/api/briefing` response (which cannot change HTTP status once the
 * first heartbeat byte has been flushed).
 */
export function aiErrorPayload(error: unknown): AiErrorPayload {
  if (error instanceof ZodError) {
    return {
      status: 422,
      body: {
        error: "数据结构校验失败",
        code: "VALIDATION_FAILED",
        stage: "Schema",
        details: error.flatten(),
      },
    };
  }
  if (error instanceof AiConfigError) {
    return {
      status: error.status,
      body: { error: error.message, code: error.code, stage: "Config" },
    };
  }
  const info = aiErrorMessage(error);
  const { status, stage, code } = classify(error);
  return {
    status,
    body: {
      error: info.message,
      code: code ?? info.code ?? "AI_UNKNOWN",
      stage,
    },
  };
}

export function aiErrorResponse(error: unknown) {
  const { status, body } = aiErrorPayload(error);
  return NextResponse.json(body, { status });
}

export function aiSuccess<T>(data: T) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
