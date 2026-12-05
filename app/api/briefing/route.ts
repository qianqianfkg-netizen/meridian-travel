import { NextRequest, NextResponse } from "next/server";
import {
  BriefingRequestSchema,
  BriefingResponseSchema,
  CountryBriefingRequestSchema,
  CountryBriefingResponseSchema,
} from "@/types/ai";
import {
  ArchiveMissError,
  briefingToProfile,
  generateCountryBriefing,
} from "@/lib/server/briefing-generation";
import {
  aiErrorPayload,
  aiErrorResponse,
  aiSuccess,
} from "@/lib/server/ai-http";
import { createAiDeadline } from "@/lib/server/llm";
import { readHeaderRuntimeConfig } from "@/lib/server/ai-config";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STREAM_HEADER = "x-meridian-stream";

/**
 * Streaming response used by the browser UI.
 *
 * Vercel Hobby caps function execution at 60s, and some gateways kill a
 * connection that stays silent for too long. This response flushes HTTP 200
 * immediately, writes a "\n" heartbeat every 2s while the two concurrent LLM
 * calls run, then appends the final JSON payload. The client trims the text
 * and JSON.parse()s it. Legacy/JSON clients simply do not send the header and
 * keep receiving a normal JSON response.
 */
function streamBriefing(payload: {
  countryName: string;
  forceRefresh: boolean;
  byok: boolean;
}) {
  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const abort = new AbortController();
  const deadline = createAiDeadline(55_000);
  const abortDeadline = () => abort.abort();
  deadline.signal.addEventListener("abort", abortDeadline);

  const stopHeartbeat = () => {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          closed = true;
          stopHeartbeat();
          abort.abort();
        }
      };
      const finish = (text: string) => {
        if (closed) return;
        stopHeartbeat();
        deadline.signal.removeEventListener("abort", abortDeadline);
        // Write the final payload *before* marking the stream closed.
        try {
          controller.enqueue(encoder.encode(`\n${text}\n`));
        } catch {
          /* stream already gone */
        }
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      // Immediate first byte so the platform flushes headers to the browser.
      send("\n");
      heartbeat = setInterval(() => send("\n"), 2_000);

      generateCountryBriefing(payload.countryName, payload.forceRefresh, {
        deadline,
        byok: payload.byok,
      })
        .then((result) => {
          try {
            finish(JSON.stringify(CountryBriefingResponseSchema.parse(result)));
          } catch (parseError) {
            const info = aiErrorPayload(parseError);
            finish(
              JSON.stringify({
                ...info.body,
                httpStatus: info.status,
                ok: false,
              }),
            );
          }
        })
        .catch((error) => {
          const info =
            error instanceof ArchiveMissError
              ? {
                  status: 404,
                  body: {
                    error: error.message,
                    code: error.code,
                    stage: "Archive" as const,
                  },
                }
              : aiErrorPayload(error);
          finish(
            JSON.stringify({
              ...info.body,
              httpStatus: info.status,
              ok: false,
            }),
          );
        });
    },
    cancel() {
      closed = true;
      stopHeartbeat();
      abort.abort();
      deadline.signal.removeEventListener("abort", abortDeadline);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * POST /api/briefing
 *
 * Module 2 contract:
 *   { countryName: string, forceRefresh?: boolean }
 *   → { source: "ai" | "cache" | "archive", cached, briefing, ... }
 *
 * The legacy `{ query, focus }` shape is still accepted and projected into
 * the old `CountryProfile` envelope so v0.2 scripts keep working.
 */
export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const raw = (await request.json()) as unknown;
    const isModule2 =
      Boolean(raw) &&
      typeof raw === "object" &&
      "countryName" in (raw as Record<string, unknown>);

    if (isModule2) {
      const payload = CountryBriefingRequestSchema.parse(raw);
      const deadline = createAiDeadline(55_000);
      const byok = Boolean(readHeaderRuntimeConfig()?.apiKey?.trim());
      if (request.headers.get(STREAM_HEADER) === "1") {
        return streamBriefing({
          countryName: payload.countryName,
          forceRefresh: Boolean(payload.forceRefresh),
          byok,
        });
      }
      const result = await generateCountryBriefing(
        payload.countryName,
        payload.forceRefresh,
        { deadline, byok },
      );
      return aiSuccess(CountryBriefingResponseSchema.parse(result));
    }

    const legacy = BriefingRequestSchema.parse(raw);
    const result = await generateCountryBriefing(legacy.query, false, {
      deadline: createAiDeadline(55_000),
      byok: Boolean(readHeaderRuntimeConfig()?.apiKey?.trim()),
    });
    return aiSuccess(
      BriefingResponseSchema.parse({
        source: result.source === "ai" ? "ai" : "mock",
        profile: briefingToProfile(result.briefing),
        research: result.research,
        notice: result.notice,
        elapsedMs: result.elapsedMs,
      }),
    );
  } catch (error) {
    if (error instanceof ArchiveMissError) {
      return NextResponse.json(
        { error: error.message, code: error.code, stage: "Archive" },
        { status: 404 },
      );
    }
    return aiErrorResponse(error);
  }
}
