import { headers } from "next/headers";
import type { AiConfigInput, AiEngineStatus } from "@/types/ai";
import {
  AI_RUNTIME_HEADERS,
  DEFAULT_AI_BASE_URL,
  clampRuntimeField,
  isDeepSeekBaseUrl,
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
  visionApiKey?: string;
  visionBaseUrl: string;
  visionModel: string;
  tavilyKey?: string;
  source: "env" | "runtime" | "none";
};

const RUNTIME_FILE = "ai-runtime.json";

function parseIpv4(host: string): number[] | null {
  if (!/^[0-9.]+$/.test(host)) return null;
  const parts = host.split(".");
  if (parts.length > 4 || parts.some((part) => part.length === 0)) return null;
  const numbers: number[] = [];
  for (const [index, part] of parts.entries()) {
    let value: number;
    if (/^0[xX][0-9a-fA-F]+$/.test(part)) {
      value = Number.parseInt(part.slice(2), 16);
    } else if (/^0[0-7]+$/.test(part)) {
      value = Number.parseInt(part.slice(1), 8);
    } else if (/^\d+$/.test(part)) {
      value = Number.parseInt(part, 10);
    } else {
      return null;
    }
    if (!Number.isSafeInteger(value) || value < 0 || value > 255) return null;
    if (index === parts.length - 1 && value > 255) return null;
    numbers.push(value);
  }
  while (numbers.length < 4) numbers.push(0);
  return numbers;
}

function isBlockedIpv4(host: string): boolean {
  const ip = parseIpv4(host);
  if (!ip) return false;
  const [a = 0, b = 0] = ip;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a === 169 && b === 254 ||
    a === 172 && b >= 16 && b <= 31 ||
    a === 192 && b === 168 ||
    a === 100 && b >= 64 && b <= 127 ||
    a === 192 && b === 0 ||
    a === 198 && (b === 18 || b === 19) ||
    a >= 224
  );
}

function isBlockedIpv6(host: string): boolean {
  const value = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (value === "::" || value === "::1") return true;
  if (value.startsWith("fc") || value.startsWith("fd")) return true;
  if (value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb")) {
    return true;
  }
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped) return isBlockedIpv4(mapped[1] ?? "");
  return false;
}

function isBlockedHost(host: string): boolean {
  const normalized = host.toLowerCase().replace(/\.$/, "");
  if (normalized === "localhost" || normalized.endsWith(".localhost")) return true;
  if (isBlockedIpv4(normalized)) return true;
  if (normalized.includes(":")) return isBlockedIpv6(normalized);
  return false;
}

function isValidBaseUrl(value: string, allowLocal = false): boolean {
  try {
    const url = new URL(value);
    const sandbox = process.env.MERIDIAN_E2E_SANDBOX;
    const localDevelopment =
      process.env.NODE_ENV !== "production" || Boolean(sandbox && sandbox.trim());
    const httpsOnly = !allowLocal || !localDevelopment;
    if (url.protocol !== "https:" && !(httpsOnly === false && url.protocol === "http:")) {
      return false;
    }
    if (url.username || url.password) return false;
    const host = url.hostname;
    if (httpsOnly === false && url.protocol === "http:") {
      return host === "localhost" || host === "127.0.0.1" || host === "::1";
    }
    if (isBlockedHost(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function assertSafeCustomBaseUrl(value: string): void {
  if (!isValidBaseUrl(value, true)) {
    throw new AiConfigError("INVALID_BASE_URL", "baseUrl 不是允许的外连地址");
  }
}

export const SAFE_FETCH_INIT = { redirect: "error" } as const;

export class AiConfigError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function readHeaderRuntimeConfig(): AiRuntimeConfig | null {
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
    const visionBaseUrl = clampRuntimeField(
      "visionBaseUrl",
      incoming.get(AI_RUNTIME_HEADERS.visionBaseUrl),
    );
    const visionApiKey = clampRuntimeField(
      "visionApiKey",
      incoming.get(AI_RUNTIME_HEADERS.visionApiKey),
    );
    const visionModel = clampRuntimeField(
      "visionModel",
      incoming.get(AI_RUNTIME_HEADERS.visionModel),
    );
    const tavilyKey = clampRuntimeField(
      "tavilyKey",
      incoming.get(AI_RUNTIME_HEADERS.tavilyKey),
    );
    if (baseUrl && isValidBaseUrl(baseUrl, true)) config.baseUrl = baseUrl;
    if (apiKey) config.apiKey = apiKey;
    if (model) config.model = model;
    if (visionBaseUrl && isValidBaseUrl(visionBaseUrl, true)) config.visionBaseUrl = visionBaseUrl;
    if (visionApiKey) config.visionApiKey = visionApiKey;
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
    const visionBaseUrl = clampRuntimeField("visionBaseUrl", record.visionBaseUrl);
    const visionApiKey = clampRuntimeField("visionApiKey", record.visionApiKey);
    const visionModel = clampRuntimeField("visionModel", record.visionModel);
    const tavilyKey = clampRuntimeField("tavilyKey", record.tavilyKey);
    if (baseUrl && isValidBaseUrl(baseUrl, true)) config.baseUrl = baseUrl;
    if (apiKey) config.apiKey = apiKey;
    if (model) config.model = model;
    if (visionBaseUrl && isValidBaseUrl(visionBaseUrl, true)) config.visionBaseUrl = visionBaseUrl;
    if (visionApiKey) config.visionApiKey = visionApiKey;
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
    "visionBaseUrl",
    "visionApiKey",
    "visionModel",
    "tavilyKey",
  ] as const) {
    if (headerConfig?.[field]) merged[field] = headerConfig[field];
  }
  return merged;
}

const REASONING_MODEL_PATTERN = /(deepseek[-_](reasoner|flash|r1)|reasoner|thinking)/i;

/**
 * DeepSeek reasoning/thinking models can consume the entire `max_tokens`
 * budget in `reasoning_content` (content_length: 0, finish_reason: length).
 * Map them to the plain `deepseek-chat` model unless the operator explicitly
 * opts in with `LLM_ALLOW_REASONING=1`.
 */
function normaliseModelForBaseUrl(model: string, baseUrl: string): string {
  if (!isDeepSeekBaseUrl(baseUrl)) return model;
  if (process.env.LLM_ALLOW_REASONING === "1") return model;
  if (REASONING_MODEL_PATTERN.test(model)) {
    console.warn(
      `[ai] reasoning model "${model}" mapped to deepseek-chat to avoid token exhaustion`,
    );
    return "deepseek-chat";
  }
  return model;
}

export function resolveAiConfigRuntime(): AiRuntimeConfig | null {
  return mergeRuntime(null, readHeaderRuntimeConfig());
}

export async function resolveAiConfig(): Promise<ResolvedAiConfig> {
  const headerConfig = readHeaderRuntimeConfig();
  const runtime = mergeRuntime(await readRuntime(), headerConfig);

  const runtimeKey = runtime?.apiKey?.trim();
  const runtimeBaseUrl = runtime?.baseUrl?.trim() || DEFAULT_AI_BASE_URL;
  const envBaseUrl = process.env.LLM_BASE_URL?.trim() || DEFAULT_AI_BASE_URL;
  const envKey = process.env.LLM_API_KEY?.trim();
  assertSafeCustomBaseUrl(envBaseUrl);
  assertSafeCustomBaseUrl(runtimeBaseUrl);
  const baseUrl = runtime?.baseUrl?.trim() || envBaseUrl;
  // A custom endpoint must never inherit the server's shared key: the key is
  // bound to the trusted default endpoint and would otherwise be exfiltrated.
  const usesCustomBaseUrl = baseUrl !== DEFAULT_AI_BASE_URL;
  if (usesCustomBaseUrl && !runtimeKey) {
    throw new AiConfigError(
      "MISSING_BYOK_API_KEY",
      "自定义 baseUrl 必须同时提供对应的 API Key",
    );
  }
  const apiKey = runtimeKey || (usesCustomBaseUrl ? undefined : envKey);
  const model =
    runtime?.model?.trim() ||
    process.env.LLM_MODEL?.trim() ||
    suggestedModelFor(baseUrl);
  const envVisionBaseUrl = process.env.LLM_VISION_BASE_URL?.trim();
  if (envVisionBaseUrl) assertSafeCustomBaseUrl(envVisionBaseUrl);
  const envVisionKey = process.env.LLM_VISION_API_KEY?.trim();
  const runtimeVisionBaseUrl = runtime?.visionBaseUrl?.trim();
  if (runtimeVisionBaseUrl) assertSafeCustomBaseUrl(runtimeVisionBaseUrl);
  const runtimeVisionKey = runtime?.visionApiKey?.trim();
  const explicitVisionBaseUrl = runtimeVisionBaseUrl || envVisionBaseUrl;
  const visionBaseUrl = explicitVisionBaseUrl || baseUrl;
  const usesCustomVisionBaseUrl = explicitVisionBaseUrl
    ? visionBaseUrl !== DEFAULT_AI_BASE_URL
    : false;
  if (usesCustomVisionBaseUrl && !runtimeVisionKey && !envVisionKey) {
    throw new AiConfigError(
      "MISSING_BYOK_VISION_API_KEY",
      "自定义 Vision baseUrl 必须同时提供对应的 Vision API Key",
    );
  }
  const visionApiKey =
    runtimeVisionKey ||
    (explicitVisionBaseUrl ? envVisionKey : envVisionKey || apiKey);
  const visionModel =
    runtime?.visionModel?.trim() ||
    process.env.LLM_VISION_MODEL?.trim() ||
    (usesCustomVisionBaseUrl ? suggestedModelFor(visionBaseUrl) : model);
  const tavilyKey =
    runtime?.tavilyKey?.trim() || process.env.TAVILY_API_KEY?.trim() || undefined;

  const source: ResolvedAiConfig["source"] = runtimeKey || runtime?.visionApiKey?.trim()
    ? "runtime"
    : apiKey || visionApiKey
      ? "env"
      : "none";

  return {
    apiKey,
    baseUrl,
    model: normaliseModelForBaseUrl(model, baseUrl),
    visionApiKey,
    visionBaseUrl,
    visionModel: normaliseModelForBaseUrl(visionModel, visionBaseUrl),
    tavilyKey,
    source,
  };
}

export async function getAiStatus(): Promise<AiEngineStatus> {
  const config = await resolveAiConfig();
  return {
    configured: Boolean(config.apiKey),
    vision: Boolean(config.visionApiKey && config.visionModel),
    tavily: Boolean(config.tavilyKey),
    source: config.source,
    visionReady: Boolean(config.visionApiKey && config.visionModel),
  };
}

export async function saveAiConfig(input: AiConfigInput): Promise<AiEngineStatus> {
  const current = mergeRuntime(await readRuntime(), readHeaderRuntimeConfig()) ?? {};
  const next: AiRuntimeConfig = { ...current };

  if (input.baseUrl !== undefined && input.baseUrl !== "") {
    const baseUrl = input.baseUrl.replace(/\/+$/, "");
    assertSafeCustomBaseUrl(baseUrl);
    next.baseUrl = baseUrl;
  }
  if (input.model !== undefined && input.model !== "") next.model = input.model;
  if (input.visionBaseUrl !== undefined && input.visionBaseUrl !== "") {
    const visionBaseUrl = input.visionBaseUrl.replace(/\/+$/, "");
    assertSafeCustomBaseUrl(visionBaseUrl);
    next.visionBaseUrl = visionBaseUrl;
  }
  if (input.visionModel !== undefined && input.visionModel !== "") {
    next.visionModel = input.visionModel;
  }
  if (input.apiKey) next.apiKey = input.apiKey;
  if (input.visionApiKey) next.visionApiKey = input.visionApiKey;
  if (input.tavilyKey) next.tavilyKey = input.tavilyKey;
  if (next.baseUrl && next.baseUrl !== DEFAULT_AI_BASE_URL && !next.apiKey) {
    throw new AiConfigError(
      "MISSING_BYOK_API_KEY",
      "自定义 baseUrl 必须同时提供对应的 API Key",
    );
  }
  if (next.visionBaseUrl && next.visionBaseUrl !== DEFAULT_AI_BASE_URL && !next.visionApiKey) {
    throw new AiConfigError(
      "MISSING_BYOK_VISION_API_KEY",
      "自定义 Vision baseUrl 必须同时提供对应的 Vision API Key",
    );
  }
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
