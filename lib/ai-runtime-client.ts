"use client";

import {
  AI_RUNTIME_FIELDS,
  AI_RUNTIME_HEADERS,
  clampRuntimeField,
  type AiRuntimeConfig,
  type AiRuntimeField,
} from "@/lib/ai-runtime";

/**
 * Browser-side BYOK store.
 *
 * The config lives in `localStorage` so it survives Vercel/serverless cold
 * starts (where the server's `/tmp/.data` cache is empty). A tiny fetch
 * wrapper forwards it to same-origin AI endpoints via headers; the server
 * prefers those headers over its own file / environment configuration.
 */

export const AI_RUNTIME_STORAGE_KEY = "meridian.ai-runtime.v1";

const AI_API_PATHS = ["/api/ai", "/api/briefing", "/api/atoms", "/api/ocr"];

type AiRuntimeWindow = Window & {
  __meridianAiFetch?: typeof fetch;
};

export function readClientAiRuntime(): AiRuntimeConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AI_RUNTIME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const config: AiRuntimeConfig = {};
    for (const field of AI_RUNTIME_FIELDS) {
      const value = clampRuntimeField(
        field,
        (parsed as Record<string, unknown>)[field],
      );
      if (value) config[field] = value;
    }
    return Object.keys(config).length > 0 ? config : null;
  } catch {
    return null;
  }
}

export function saveClientAiRuntime(
  patch: AiRuntimeConfig,
): AiRuntimeConfig | null {
  if (typeof window === "undefined") return null;
  const current = readClientAiRuntime() ?? {};
  const merged: AiRuntimeConfig = { ...current };
  for (const field of AI_RUNTIME_FIELDS) {
    const value = clampRuntimeField(field, patch[field]);
    if (value) merged[field] = value;
  }
  merged.updatedAt = new Date().toISOString();
  try {
    window.localStorage.setItem(AI_RUNTIME_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return null;
  }
}

export function clearClientAiRuntime(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AI_RUNTIME_STORAGE_KEY);
  } catch {
    /* localStorage may be unavailable in private mode */
  }
}

export function aiRuntimeHeaders(
  runtime: AiRuntimeConfig | null = readClientAiRuntime(),
): Record<string, string> {
  if (!runtime) return {};
  const headers: Record<string, string> = {};
  for (const field of AI_RUNTIME_FIELDS) {
    const value = clampRuntimeField(field, runtime[field]);
    if (value) headers[AI_RUNTIME_HEADERS[field]] = value;
  }
  return headers;
}

function isAiApiRequest(input: RequestInfo | URL): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url =
      input instanceof Request
        ? new URL(input.url)
        : new URL(String(input), window.location.origin);
    if (url.origin !== window.location.origin) return false;
    return AI_API_PATHS.some(
      (base) => url.pathname === base || url.pathname.startsWith(`${base}/`),
    );
  } catch {
    return false;
  }
}

/**
 * Install a transparent fetch wrapper that attaches the BYOK config headers
 * to same-origin AI requests. Returns an uninstall function.
 */
export function installAiRuntimeFetch(): () => void {
  if (typeof window === "undefined") return () => {};
  const scope = window as AiRuntimeWindow;
  if (scope.__meridianAiFetch) return () => {};

  const original = window.fetch.bind(window);

  const wrapped: typeof fetch = async (input, init) => {
    const runtime = readClientAiRuntime();
    if (!runtime || !isAiApiRequest(input)) return original(input, init);

    const headers = new Headers(
      init?.headers ??
        (input instanceof Request ? input.headers : undefined),
    );
    for (const [name, value] of Object.entries(aiRuntimeHeaders(runtime))) {
      if (!headers.has(name)) headers.set(name, value);
    }

    return original(input, { ...init, headers });
  };

  scope.__meridianAiFetch = wrapped;
  window.fetch = wrapped;

  return () => {
    if (scope.__meridianAiFetch === wrapped) {
      window.fetch = original;
      delete scope.__meridianAiFetch;
    }
  };
}

export type { AiRuntimeConfig, AiRuntimeField };
