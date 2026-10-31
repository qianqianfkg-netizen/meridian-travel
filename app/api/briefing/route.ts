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
}) {
  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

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
        }
      };
      const finish = (text: string) => {
        if (closed) return;
        stopHeartbeat();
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

      generateCountryBriefing(payload.countryName, payload.forceRefresh)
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
      // Client disconnected: stop heartbeats. Generation itself is allowed to
      // finish (tokens are already in flight) but enqueues become no-ops.
      closed = true;
      stopHeartbeat();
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
      if (request.headers.get(STREAM_HEADER) === "1") {
        return streamBriefing({
          countryName: payload.countryName,
          forceRefresh: Boolean(payload.forceRefresh),
        });
      }
      const result = await generateCountryBriefing(
        payload.countryName,
        payload.forceRefresh,
      );
      return aiSuccess(CountryBriefingResponseSchema.parse(result));
    }

    const legacy = BriefingRequestSchema.parse(raw);
    const result = await generateCountryBriefing(legacy.query, false);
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
