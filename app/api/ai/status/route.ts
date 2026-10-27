import { getAiStatus } from "@/lib/server/ai-config";
import { aiSuccess } from "@/lib/server/ai-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return aiSuccess(await getAiStatus());
}
