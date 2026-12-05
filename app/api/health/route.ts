import { ok } from "@/lib/server/api";
import { storageInfo } from "@/lib/server/trip-store";
import { getAiStatus } from "@/lib/server/ai-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const ai = await getAiStatus();
  return ok({
    status: "ok",
    app: "Meridian Travel Workbench",
    storage: storageInfo(),
    ai: {
      configured: ai.configured,
      vision: ai.vision,
      tavily: ai.tavily,
      source: ai.source,
      visionReady: ai.visionReady,
    },
    time: new Date().toISOString(),
  });
}
