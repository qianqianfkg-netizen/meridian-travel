/**
 * Shared AI runtime-configuration contract.
 *
 * The same field names and header names are used by:
 *   - the browser (localStorage → request headers, BYOK)
 *   - the server (per-request resolution, with `/tmp/.data` fallback)
 *
 * Keeping this file framework-free means both the client bundle and the
 * Node.js runtime can import it without pulling in `next/headers`.
 */

export const DEFAULT_AI_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_AI_MODEL = "gpt-4o-mini";
export const DEEPSEEK_AI_MODEL = "deepseek-chat";

/**
 * Request headers used to forward a browser-held (BYOK) runtime config to the
 * server. Only ever sent to same-origin `/api/*` AI endpoints.
 */
export const AI_RUNTIME_HEADERS = {
  baseUrl: "x-meridian-ai-base-url",
  apiKey: "x-meridian-ai-key",
  model: "x-meridian-ai-model",
  visionBaseUrl: "x-meridian-ai-vision-base-url",
  visionApiKey: "x-meridian-ai-vision-key",
  visionModel: "x-meridian-ai-vision-model",
  tavilyKey: "x-meridian-ai-tavily-key",
} as const;

export type AiRuntimeField = keyof typeof AI_RUNTIME_HEADERS;

export type AiRuntimeConfig = {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  visionBaseUrl?: string;
  visionApiKey?: string;
  visionModel?: string;
  tavilyKey?: string;
  updatedAt?: string;
};

export const AI_RUNTIME_FIELDS: readonly AiRuntimeField[] = [
  "baseUrl",
  "apiKey",
  "model",
  "visionBaseUrl",
  "visionApiKey",
  "visionModel",
  "tavilyKey",
];

const FIELD_LIMITS: Record<AiRuntimeField, number> = {
  baseUrl: 300,
  apiKey: 400,
  model: 160,
  visionBaseUrl: 300,
  visionApiKey: 400,
  visionModel: 160,
  tavilyKey: 400,
};

/** Trim + bound a single runtime field; empty strings become `undefined`. */
export function clampRuntimeField(
  field: AiRuntimeField,
  value: unknown,
): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, FIELD_LIMITS[field]);
}

export function isDeepSeekBaseUrl(baseUrl?: string | null): boolean {
  return (baseUrl ?? "").toLowerCase().includes("deepseek");
}

/**
 * Default model suggestion for a base URL. DeepSeek's OpenAI-compatible
 * endpoint speaks `deepseek-chat`, everything else falls back to the
 * historically supported `gpt-4o-mini` preset.
 */
export function suggestedModelFor(baseUrl?: string | null): string {
  return isDeepSeekBaseUrl(baseUrl) ? DEEPSEEK_AI_MODEL : DEFAULT_AI_MODEL;
}

/** Known defaults that may safely be auto-replaced when the base URL changes. */
export function isDefaultModelPreset(model?: string | null): boolean {
  const value = (model ?? "").trim();
  return value === DEFAULT_AI_MODEL || value === DEEPSEEK_AI_MODEL;
}

/** Best-effort hostname extraction for status displays. */
export function providerHostFor(baseUrl?: string | null): string | undefined {
  try {
    return new URL((baseUrl ?? "").trim()).hostname || undefined;
  } catch {
    return undefined;
  }
}

/** Mask a secret for display; never returns the full key. */
export function maskSecret(value?: string | null): string | undefined {
  const key = (value ?? "").trim();
  if (!key) return undefined;
  return `••••••${key.slice(-4)}`;
}
