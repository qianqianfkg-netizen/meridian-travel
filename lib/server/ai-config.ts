import { promises as fs } from "node:fs";
import path from "node:path";
import type { AiConfigInput, AiEngineStatus } from "@/types/ai";

const DATA_DIR = path.join(process.cwd(), ".data");
const RUNTIME_FILE = path.join(DATA_DIR, "ai-runtime.json");

type RuntimeConfig = {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  visionModel?: string;
  tavilyKey?: string;
  updatedAt?: string;
};

export type ResolvedAiConfig = {
  apiKey?: string;
  baseUrl: string;
  model: string;
  visionModel: string;
  tavilyKey?: string;
  source: "env" | "runtime" | "none";
};

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o-mini";

async function readRuntime(): Promise<RuntimeConfig | null> {
  try {
    const raw = await fs.readFile(RUNTIME_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as RuntimeConfig;
  } catch {
    return null;
  }
}

export async function resolveAiConfig(): Promise<ResolvedAiConfig> {
  const runtime = await readRuntime();
  const runtimeKey = runtime?.apiKey?.trim();
  const envKey = process.env.LLM_API_KEY?.trim();
  const apiKey = runtimeKey || envKey;
  return {
    apiKey,
    baseUrl:
      runtime?.baseUrl?.trim() ||
      process.env.LLM_BASE_URL?.trim() ||
      DEFAULT_BASE_URL,
    model:
      runtime?.model?.trim() ||
      process.env.LLM_MODEL?.trim() ||
      DEFAULT_MODEL,
    visionModel:
      runtime?.visionModel?.trim() ||
      process.env.LLM_VISION_MODEL?.trim() ||
      process.env.LLM_MODEL?.trim() ||
      DEFAULT_MODEL,
    tavilyKey:
      runtime?.tavilyKey?.trim() || process.env.TAVILY_API_KEY?.trim() || undefined,
    source: runtimeKey ? "runtime" : envKey ? "env" : "none",
  };
}

export async function getAiStatus(): Promise<AiEngineStatus> {
  const config = await resolveAiConfig();
  let provider: string | undefined;
  try {
    provider = new URL(config.baseUrl).hostname;
  } catch {
    provider = undefined;
  }
  const key = config.apiKey;
  return {
    configured: Boolean(key),
    vision: Boolean(key && config.visionModel),
    tavily: Boolean(config.tavilyKey),
    source: config.source,
    baseUrl: config.baseUrl,
    model: config.model,
    visionModel: config.visionModel,
    keyHint: key ? `••••••${key.slice(-4)}` : undefined,
    provider,
  };
}

export async function saveAiConfig(input: AiConfigInput): Promise<AiEngineStatus> {
  const current = (await readRuntime()) ?? {};
  const next: RuntimeConfig = {
    ...current,
    baseUrl:
      input.baseUrl !== undefined && input.baseUrl !== ""
        ? input.baseUrl.replace(/\/+$/, "")
        : current.baseUrl,
    model:
      input.model !== undefined && input.model !== ""
        ? input.model
        : current.model,
    visionModel:
      input.visionModel !== undefined && input.visionModel !== ""
        ? input.visionModel
        : current.visionModel,
    updatedAt: new Date().toISOString(),
  };
  if (input.apiKey) next.apiKey = input.apiKey;
  if (input.tavilyKey) next.tavilyKey = input.tavilyKey;
  await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await fs.writeFile(RUNTIME_FILE, JSON.stringify(next, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  return getAiStatus();
}

export async function clearRuntimeAiConfig(): Promise<AiEngineStatus> {
  await fs.rm(RUNTIME_FILE, { force: true });
  return getAiStatus();
}

export function aiRuntimeFile() {
  return RUNTIME_FILE;
}
