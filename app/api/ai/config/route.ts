import { NextRequest } from "next/server";
import { AiConfigInputSchema } from "@/types/ai";
import {
  clearRuntimeAiConfig,
  getAiStatus,
  saveAiConfig,
} from "@/lib/server/ai-config";
import { aiErrorResponse, aiSuccess } from "@/lib/server/ai-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  return aiSuccess(await getAiStatus());
}

export async function POST(request: NextRequest) {
  try {
    const input = AiConfigInputSchema.parse(await request.json());
    if (input.baseUrl) {
      try {
        new URL(input.baseUrl);
      } catch {
        return Response.json(
          {
            error: "BASE_URL 不是合法的 URL",
            code: "INVALID_BASE_URL",
          },
          { status: 400 },
        );
      }
    }
    const status = await saveAiConfig(input);
    return aiSuccess(status);
  } catch (error) {
    return aiErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    return aiSuccess(await clearRuntimeAiConfig());
  } catch (error) {
    return aiErrorResponse(error);
  }
}
