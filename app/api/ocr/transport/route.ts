import { NextRequest } from "next/server";
import { OcrTransportRequestSchema, OcrTransportResponseSchema } from "@/types/ai";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { chatVision } from "@/lib/server/llm";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import {
  VISION_TICKET_SYSTEM,
  VISION_TICKET_USER,
} from "@/lib/server/ai-prompts";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const payload = OcrTransportRequestSchema.parse(await request.json());
    const config = await resolveAiConfig();
    if (!config.apiKey) {
      return Response.json(
        {
          error: "未配置 LLM_API_KEY，请使用本地 OCR",
          code: "AI_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }
    if (!config.visionModel) {
      return Response.json(
        {
          error: "未配置 LLM_VISION_MODEL，请使用本地 OCR",
          code: "VISION_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const result = await chatVision({
      system: VISION_TICKET_SYSTEM,
      prompt: payload.hint
        ? `${VISION_TICKET_USER}\n用户补充：${payload.hint}`
        : VISION_TICKET_USER,
      imageDataUrl: payload.image,
      schema: OcrTransportResponseSchema.shape.ticket,
      timeoutMs: 20_000,
    });

    return aiSuccess(
      OcrTransportResponseSchema.parse({
        source: "llm",
        ticket: result.data,
        model: result.model,
        elapsedMs: result.elapsedMs,
      }),
    );
  } catch (error) {
    return aiErrorResponse(error);
  }
}
