import { headers } from "next/headers";
import type { AiConfigInput, AiEngineStatus } from "@/types/ai";
import {
  AI_RUNTIME_HEADERS,
  DEFAULT_AI_BASE_URL,
  clampRuntimeField,
  maskSecret,
  providerHostFor,
  suggestedModelFor,
  type AiRuntimeConfig,
} from "@/lib/ai-runtime";
import {
  dataFilePath,
  readDataFile,
  removeDataFile,
  writeDataFileAtomic,
} from "@/lib/server/data-dir";

/**
 * AI engine configuration resolution.
 *
 * Priority (highest first):
 *   1. Per-request runtime config forwarded by the browser via headers
 *      (`x-meridian-ai-*`). This is what keeps BYOK config alive across
 *      Vercel/serverless cold starts.
 *   2. `ai-runtime.json` in the writable data dir (`<cwd>/.data` locally,
 *      `/tmp/.data` on serverless — see `lib/server/data-dir.ts`).
 *   3. `process.env` (`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` / ...).
 *   4. Built-in defaults, including the DeepSeek model preset.
 */

export type ResolvedAiConfig = {
  apiKey?: string;
  baseUrl: string;
  model: string;
  visionModel: string;
  tavilyKey?: string;
  source: "env" | "runtime" | "none";
};

const RUNTIME_FILE = "ai-runtime.json";

function isValidBaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function readHeaderRuntimeConfig(): AiRuntimeConfig | null {
  try {
    const incoming = headers();
    const config: AiRuntimeConfig = {};
    const baseUrl = clampRuntimeField(
      "baseUrl",
      incoming.get(AI_RUNTIME_HEADERS.baseUrl),
    );
    const apiKey = clampRuntimeField(
      "apiKey",
      incoming.get(AI_RUNTIME_HEADERS.apiKey),
    );
    const model = clampRuntimeField(
      "model",
      incoming.get(AI_RUNTIME_HEADERS.model),
    );
    const visionModel = clampRuntimeField(
      "visionModel",
      incoming.get(AI_RUNTIME_HEADERS.visionModel),
    );
    const tavilyKey = clampRuntimeField(
      "tavilyKey",
      incoming.get(AI_RUNTIME_HEADERS.tavilyKey),
    );
    if (baseUrl && isValidBaseUrl(baseUrl)) config.baseUrl = baseUrl;
    if (apiKey) config.apiKey = apiKey;
    if (model) config.model = model;
    if (visionModel) config.visionModel = visionModel;
    if (tavilyKey) config.tavilyKey = tavilyKey;
    return Object.keys(config).length > 0 ? config : null;
  } catch {
    // `headers()` throws outside a request scope (e.g. some build-time
    // evaluation); treat that as "no per-request config".
    return null;
  }
}

async function readRuntime(): Promise<AiRuntimeConfig | null> {
  const raw = await readDataFile(RUNTIME_FILE);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const config: AiRuntimeConfig = {};
    const baseUrl = clampRuntimeField("baseUrl", record.baseUrl);
    const apiKey = clampRuntimeField("apiKey", record.apiKey);
    const model = clampRuntimeField("model", record.model);
    const visionModel = clampRuntimeField("visionModel", record.visionModel);
    const tavilyKey = clampRuntimeField("tavilyKey", record.tavilyKey);
    if (baseUrl && isValidBaseUrl(baseUrl)) config.baseUrl = baseUrl;
    if (apiKey) config.apiKey = apiKey;
    if (model) config.model = model;
    if (visionModel) config.visionModel = visionModel;
    if (tavilyKey) config.tavilyKey = tavilyKey;
    if (typeof record.updatedAt === "string") config.updatedAt = record.updatedAt;
    return Object.keys(config).length > 0 ? config : null;
  } catch {
    return null;
  }
}

function mergeRuntime(
  fileConfig: AiRuntimeConfig | null,
  headerConfig: AiRuntimeConfig | null,
): AiRuntimeConfig | null {
  if (!fileConfig && !headerConfig) return null;
  const merged: AiRuntimeConfig = { ...(fileConfig ?? {}) };
  for (const field of [
    "baseUrl",
    "apiKey",
    "model",
    "visionModel",
    "tavilyKey",
  ] as const) {
    if (headerConfig?.[field]) merged[field] = headerConfig[field];
  }
  return merged;
}

export async function resolveAiConfig(): Promise<ResolvedAiConfig> {
  const headerConfig = readHeaderRuntimeConfig();
  const runtime = mergeRuntime(await readRuntime(), headerConfig);

  const apiKey = runtime?.apiKey?.trim() || process.env.LLM_API_KEY?.trim();
  const baseUrl =
    runtime?.baseUrl?.trim() ||
    process.env.LLM_BASE_URL?.trim() ||
    DEFAULT_AI_BASE_URL;
  const model =
    runtime?.model?.trim() ||
    process.env.LLM_MODEL?.trim() ||
    suggestedModelFor(baseUrl);
  const visionModel =
    runtime?.visionModel?.trim() ||
    process.env.LLM_VISION_MODEL?.trim() ||
    process.env.LLM_MODEL?.trim() ||
    model;
  const tavilyKey =
    runtime?.tavilyKey?.trim() || process.env.TAVILY_API_KEY?.trim() || undefined;

  const runtimeKey = runtime?.apiKey?.trim();
  const envKey = process.env.LLM_API_KEY?.trim();
  const source: ResolvedAiConfig["source"] = runtimeKey
    ? "runtime"
    : envKey
      ? "env"
      : "none";

  return {
    apiKey,
    baseUrl,
    model,
    visionModel,
    tavilyKey,
    source,
  };
}

export async function getAiStatus(): Promise<AiEngineStatus> {
  const config = await resolveAiConfig();
  return {
    configured: Boolean(config.apiKey),
    vision: Boolean(config.apiKey && config.visionModel),
    tavily: Boolean(config.tavilyKey),
    source: config.source,
    baseUrl: config.baseUrl,
    model: config.model,
    visionModel: config.visionModel,
    keyHint: maskSecret(config.apiKey),
    provider: providerHostFor(config.baseUrl),
  };
}

export async function saveAiConfig(input: AiConfigInput): Promise<AiEngineStatus> {
  // Cache whatever the browser forwarded as well, so warm instances (and
  // server-to-server callers) keep working without the headers.
  const current = mergeRuntime(await readRuntime(), readHeaderRuntimeConfig()) ?? {};
  const next: AiRuntimeConfig = { ...current };

  if (input.baseUrl !== undefined && input.baseUrl !== "") {
    next.baseUrl = input.baseUrl.replace(/\/+$/, "");
  }
  if (input.model !== undefined && input.model !== "") next.model = input.model;
  if (input.visionModel !== undefined && input.visionModel !== "") {
    next.visionModel = input.visionModel;
  }
  if (input.apiKey) next.apiKey = input.apiKey;
  if (input.tavilyKey) next.tavilyKey = input.tavilyKey;
  next.updatedAt = new Date().toISOString();

  await writeDataFileAtomic(RUNTIME_FILE, JSON.stringify(next, null, 2));
  return getAiStatus();
}

export async function clearRuntimeAiConfig(): Promise<AiEngineStatus> {
  await removeDataFile(RUNTIME_FILE);
  return getAiStatus();
}

export function aiRuntimeFile() {
  return dataFilePath(RUNTIME_FILE);
}
