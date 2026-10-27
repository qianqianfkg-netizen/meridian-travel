import { z } from "zod";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { chatJson } from "@/lib/server/llm";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PingSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
});

export async function POST(request: Request) {
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  try {
    const config = await resolveAiConfig();
    if (!config.apiKey) {
      return Response.json(
        {
          error: "尚未配置 LLM_API_KEY",
          code: "AI_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }
    const started = Date.now();
    const result = await chatJson({
      system:
        '你是连接测试器。只输出 JSON：{"ok":true,"message":"引擎连接成功"}。',
      user: "请返回约定的 JSON。",
      schema: PingSchema,
      maxTokens: 60,
      temperature: 0,
      timeoutMs: 20_000,
      repairAttempts: 0,
    });
    return aiSuccess({
      ok: result.ok,
      latencyMs: Date.now() - started,
      model: config.model,
      message: result.message || "模型返回正常",
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
