import { NextRequest } from "next/server";
import { z } from "zod";
import { TransportItemSchema } from "@/types/schema";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { chatVision } from "@/lib/server/llm";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import {
  VISION_TICKET_SYSTEM,
  VISION_TICKET_USER,
} from "@/lib/server/ai-prompts";
import { enforceRateLimit } from "@/lib/server/rate-limit";

const MAX_OCR_REQUEST_BYTES = 3_500_000;

const OcrTransportRequestSchema = z.object({
  image: z
    .string()
    .min(64)
    .refine(
      (value) => /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(value),
      "需要 data:image/*;base64 图片",
    ),
  hint: z.string().trim().max(300).optional(),
});

const OcrTransportResponseSchema = z.object({
  source: z.literal("llm"),
  ticket: TransportItemSchema,
  model: z.string(),
  elapsedMs: z.number().nonnegative(),
});

type OcrTransportResponse = z.infer<typeof OcrTransportResponseSchema>;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_OCR_REQUEST_BYTES) {
      return Response.json(
        {
          error: `图片请求超过 ${(MAX_OCR_REQUEST_BYTES / 1_000_000).toFixed(1)}MB 安全上限，请换用更小的图片`,
          code: "IMAGE_TOO_LARGE",
        },
        { status: 413 },
      );
    }
    const payload = OcrTransportRequestSchema.parse(JSON.parse(rawBody));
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
      timeoutMs: 18_000,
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
