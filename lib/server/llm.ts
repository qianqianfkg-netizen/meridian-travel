import { z, type ZodType } from "zod";
import { resolveAiConfig } from "@/lib/server/ai-config";
import { isDeepSeekBaseUrl } from "@/lib/ai-runtime";
import type { AiResearchHit } from "@/types/ai";

export class LlmNotConfiguredError extends Error {
  code = "AI_NOT_CONFIGURED";
  constructor() {
    super("未配置 LLM_API_KEY，当前为演示模式");
  }
}

export class LlmRequestError extends Error {
  code = "AI_REQUEST_FAILED";
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export class LlmParseError extends Error {
  code = "AI_INVALID_JSON";
  constructor(message: string) {
    super(message);
    this.name = "LlmParseError";
  }
}

/**
 * The provider stopped because it hit the output-token ceiling
 * (`finish_reason === "length"`). The JSON is likely truncated mid-object.
 */
export class LlmTruncatedError extends LlmParseError {
  code = "AI_TRUNCATED";
  finishReason = "length";
  constructor(message: string) {
    super(message);
    this.name = "LlmTruncatedError";
  }
}

type MessageContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } }
    >;

type ChatArgs<T> = {
  system: string;
  user: MessageContent;
  schema: ZodType<T, z.ZodTypeDef, any>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  repairAttempts?: number;
  jsonMode?: boolean;
  /**
   * Last-resort coercion: receives the (possibly salvaged) JSON value when
   * strict schema validation fails, and may fill secondary fields with safe
   * defaults instead of burning the already-spent tokens.
   */
  lenient?: (value: unknown) => T | null;
};

type ChatChoice = {
  message?: {
    content?: string | Array<{ type?: string; text?: string }>;
    /**
     * DeepSeek reasoning models (e.g. deepseek-reasoner / flash variants) put
     * the chain-of-thought here. Some deployments return an empty `content`
     * while the actual JSON only appears in `reasoning_content`.
     */
    reasoning_content?: string | Array<{ type?: string; text?: string }>;
  };
  finish_reason?: string;
};

type ChatResponse = {
  choices?: ChatChoice[];
  error?: { message?: string; code?: string };
};

function endpointFor(baseUrl: string) {
  const clean = baseUrl.replace(/\/+$/, "");
  return /\/chat\/completions$/i.test(clean)
    ? clean
    : `${clean}/chat/completions`;
}

function contentToText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === "object" && "text" in part
          ? String((part as { text?: unknown }).text ?? "")
          : "",
      )
      .join("\n");
  }
  return "";
}

/* ------------------------------------------------------------------ */
/* Tolerant JSON extraction                                            */
/* ------------------------------------------------------------------ */

const CODE_FENCE_RE = /```[a-zA-Z0-9_.-]*[ \t]*\r?\n?([\s\S]*?)```/g; // ```json ... ```

function stripCodeFences(input: string): string {
  if (!input.includes("```")) return input;
  return input.replace(CODE_FENCE_RE, (_match, body: string) => `\n${body}\n`);
}

/** Remove BOM / zero-width / illegal control characters, keeping \t \n \r. */
function stripIllegalChars(input: string): string {
  return input
    .replace(/^\uFEFF/, "")
    .replace(
      // eslint-disable-next-line no-control-regex
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g,
      "",
    );
}

function replaceSmartQuotes(input: string): string {
  return input
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2018\u2019\u2032]/g, "'");
}

/** Extract the outermost JSON object/array substring (first opener → last closer). */
function findJsonSlice(text: string): string | null {
  const firstObject = text.indexOf("{");
  const firstArray = text.indexOf("[");
  let start = -1;
  let closer = "";
  if (firstObject !== -1 && (firstArray === -1 || firstObject < firstArray)) {
    start = firstObject;
    closer = "}";
  } else if (firstArray !== -1) {
    start = firstArray;
    closer = "]";
  }
  if (start === -1) return null;
  const end = text.lastIndexOf(closer);
  if (end <= start) return null;
  return text.slice(start, end + 1);
}

/** Drop trailing commas before `}` / `]` (a very common LLM JSON mistake). */
function removeTrailingCommas(input: string): string {
  return input.replace(/,\s*([}\]])/g, "$1");
}

/**
 * Walk the (possibly truncated) JSON prefix and close open strings/brackets so
 * a partially streamed object can still be parsed and salvaged.
 */
function closeOpenJson(prefix: string): string {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let index = 0; index < prefix.length; index += 1) {
    const ch = prefix[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const open = stack.pop();
      if (!open) return prefix;
      if (open === "{" && ch !== "}") return prefix;
      if (open === "[" && ch !== "]") return prefix;
    }
  }
  let out = prefix;
  if (inString) out += '"';
  out = out.replace(/,\s*$/, "");
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    out += stack[index] === "{" ? "}" : "]";
  }
  return out;
}

/**
 * Best-effort salvage of a truncated JSON object: progressively cut the text
 * back to the previous `,` / `}` boundary, close the remaining brackets, and
 * try to parse. Returns `null` when nothing usable can be recovered.
 */
export function salvageJsonObject(raw: string): unknown | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = replaceSmartQuotes(
    stripIllegalChars(stripCodeFences(raw)),
  ).trim();
  let slice = findJsonSlice(cleaned);
  if (!slice) {
    // Hard truncation: the provider stopped before emitting any closing brace.
    // Fall back to "from the first opener to the end of the text" and let
    // closeOpenJson() repair the dangling string/brackets.
    const objectStart = cleaned.indexOf("{");
    const arrayStart = cleaned.indexOf("[");
    const first =
      objectStart === -1
        ? arrayStart
        : arrayStart === -1
          ? objectStart
          : Math.min(objectStart, arrayStart);
    if (first === -1) return null;
    slice = cleaned.slice(first);
  }

  const candidates: string[] = [removeTrailingCommas(slice)];
  let cursor = slice.length;
  for (let index = 0; index < 120; index += 1) {
    const comma = slice.lastIndexOf(",", cursor - 1);
    const brace = slice.lastIndexOf("}", cursor - 1);
    const cut = Math.max(comma, brace);
    if (cut <= 0) break;
    candidates.push(removeTrailingCommas(slice.slice(0, cut + 1)));
    cursor = cut;
  }

  for (const candidate of candidates) {
    const closed = closeOpenJson(candidate);
    try {
      return JSON.parse(closed) as unknown;
    } catch {
      /* try a shorter prefix */
    }
  }
  return null;
}

/**
 * The single tolerant JSON entry point for model output.
 *
 * Handles markdown code fences, leading/trailing prose, smart quotes, illegal
 * control characters, trailing commas and (as a last resort) truncated JSON.
 * Never calls `JSON.parse` on the raw model content directly.
 */
export function extractAndParseJson(raw: string): unknown {
  if (!raw || !raw.trim()) throw new LlmParseError("模型返回为空");

  const cleaned = replaceSmartQuotes(
    stripIllegalChars(stripCodeFences(raw)),
  ).trim();
  const slice = findJsonSlice(cleaned);
  if (!slice) {
    throw new LlmParseError(`模型未返回 JSON 对象（前 120 字：${cleaned.slice(0, 120)}）`);
  }

  const variants = [
    slice,
    removeTrailingCommas(slice),
    removeTrailingCommas(replaceSmartQuotes(slice)),
  ];
  for (const variant of variants) {
    try {
      return JSON.parse(variant) as unknown;
    } catch {
      /* try next repair */
    }
  }

  const salvaged = salvageJsonObject(cleaned);
  if (salvaged !== null) return salvaged;

  throw new LlmParseError(
    `模型返回的 JSON 无法解析（${slice.length} chars，前 160 字：${slice.slice(0, 160)}）`,
  );
}

/* ------------------------------------------------------------------ */
/* JSON output guidance & diagnostics                                   */
/* ------------------------------------------------------------------ */

const JSON_OUTPUT_INSTRUCTION =
  "请直接输出合法的 JSON 对象，以 { 开头，以 } 结尾，不要输出任何解释文字。";

const EMPTY_RETRY_SUFFIX =
  "IMPORTANT: Output ONLY a valid JSON object starting with { and ending with }. Do not output empty spaces.";

function ensureJsonInstruction(system: string): string {
  // Always append the brace-delimited instruction unless it is already there;
  // this is what replaces the (buggy for DeepSeek) response_format contract.
  if (system.includes("以 { 开头")) return system;
  return `${system}\n\n${JSON_OUTPUT_INSTRUCTION}`;
}

function responseDiagnostics(input: {
  finishReason?: string;
  contentText: string;
  reasoningText: string;
  raw: string;
}): string {
  return [
    `finish_reason: ${input.finishReason ?? "unknown"}`,
    `content_length: ${input.contentText.length}`,
    `reasoning_length: ${input.reasoningText.length}`,
    `raw_length: ${input.raw.length}`,
    `preview: ${JSON.stringify(input.raw.slice(0, 100))}`,
  ].join(", ");
}

/* ------------------------------------------------------------------ */
/* Chat call                                                            */
/* ------------------------------------------------------------------ */

async function callOnce<T>(
  args: ChatArgs<T>,
  jsonMode: boolean,
  extraMessages: Array<{ role: "user" | "assistant"; content: MessageContent }> = [],
): Promise<{ parsed: T; raw: string }> {
  const config = await resolveAiConfig();
  if (!config.apiKey) throw new LlmNotConfiguredError();
  // DeepSeek's official JSON mode is known to occasionally emit whitespace-only
  // content for complex nested schemas (tokens are still billed). Never send
  // `response_format` to DeepSeek; rely on prompt guidance + tolerant parsing.
  const useJsonMode = jsonMode && !isDeepSeekBaseUrl(config.baseUrl);
  const system = useJsonMode ? args.system : ensureJsonInstruction(args.system);
  const body = {
    model: args.model ?? config.model,
    messages: [
      { role: "system", content: system },
      ...extraMessages,
      { role: "user", content: args.user },
    ],
    temperature: args.temperature ?? 0.35,
    max_tokens: args.maxTokens ?? 8192,
    // Non-streaming is intentional: the two split requests already run in
    // parallel, and hand-rolled SSE concatenation is the main source of empty
    // content bugs.
    stream: false,
    ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
  };

  let response: Response;
  try {
    response = await fetch(endpointFor(config.baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(args.timeoutMs ?? 45_000),
    });
  } catch (error) {
    throw new LlmRequestError(
      `LLM 网络请求失败：${error instanceof Error ? error.message : "timeout"}`,
    );
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = text.slice(0, 500);
    try {
      const parsed = JSON.parse(text) as ChatResponse;
      message = parsed.error?.message ?? message;
    } catch {
      /* keep raw body */
    }
    throw new LlmRequestError(`LLM ${response.status}: ${message}`, response.status);
  }

  const payload = (await response.json()) as ChatResponse;
  const choice = payload.choices?.[0];
  const finishReason = choice?.finish_reason;
  const contentText = contentToText(choice?.message?.content);
  const reasoningText = contentToText(choice?.message?.reasoning_content);
  // Prefer `content`; fall back to `reasoning_content` when the provider leaves
  // `content` empty (some DeepSeek reasoning deployments do exactly that).
  const raw = contentText.trim() ? contentText : reasoningText;
  const diagnostics = responseDiagnostics({
    finishReason,
    contentText,
    reasoningText,
    raw,
  });
  if (!raw.trim()) {
    throw new LlmParseError(`模型返回为空（${diagnostics}）`);
  }

  let json: unknown;
  try {
    json = extractAndParseJson(raw);
  } catch (error) {
    // Truncated output: try to salvage whatever object was emitted so far.
    if (args.lenient) {
      const salvaged = salvageJsonObject(raw);
      if (salvaged !== null) {
        const coerced = args.lenient(salvaged);
        if (coerced !== null) return { parsed: coerced, raw };
      }
    }
    if (finishReason === "length") {
      throw new LlmTruncatedError(
        `模型输出被截断（finish_reason=length，${raw.length} 字符）：JSON 不完整（${diagnostics}）`,
      );
    }
    const message =
      error instanceof LlmParseError ? error.message : "无法解析模型输出";
    throw new LlmParseError(`${message}（${diagnostics}）`);
  }

  const validated = args.schema.safeParse(json);
  if (!validated.success) {
    const coerced = args.lenient?.(json);
    if (coerced !== null && coerced !== undefined) {
      return { parsed: coerced, raw };
    }
    const reason = validated.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    if (finishReason === "length") {
      throw new LlmTruncatedError(
        `模型输出被截断（finish_reason=length）：${reason}（${diagnostics}）`,
      );
    }
    throw new LlmParseError(`${reason}（${diagnostics}）`);
  }

  return { parsed: validated.data, raw };
}

export async function chatJson<T>(args: ChatArgs<T>): Promise<T> {
  const repairAttempts = args.repairAttempts ?? 1;
  // Default OFF: prompt guidance + tolerant extraction is safer than provider
  // JSON modes (DeepSeek can return whitespace-only content for nested schemas).
  let activeJsonMode = args.jsonMode ?? false;
  let lastError: unknown;
  let triedWithoutJsonMode = false;

  for (let attempt = 0; attempt <= repairAttempts; attempt += 1) {
    try {
      const result = await callOnce(args, activeJsonMode);
      return result.parsed;
    } catch (error) {
      lastError = error;
      if (error instanceof LlmNotConfiguredError) throw error;

      // Some OpenAI-compatible providers reject `response_format`. If it was
      // explicitly enabled, retry once without it before failing.
      if (error instanceof LlmRequestError) {
        if (
          !triedWithoutJsonMode &&
          activeJsonMode &&
          (error.status === 400 || error.status === 422)
        ) {
          triedWithoutJsonMode = true;
          activeJsonMode = false;
          try {
            const result = await callOnce(args, false);
            return result.parsed;
          } catch (retryError) {
            lastError = retryError;
            if (retryError instanceof LlmRequestError) throw retryError;
          }
        } else if (lastError instanceof LlmRequestError) {
          // Auth / network / rate-limit failures are not fixable by prompting.
          throw lastError;
        }
      }

      if (attempt < repairAttempts) {
        const isJsonIssue =
          error instanceof LlmParseError || error instanceof LlmTruncatedError;
        const message =
          error instanceof Error ? error.message : "unknown error";
        const hint =
          error instanceof LlmTruncatedError
            ? "上一次输出因为 token 上限被截断。这次请精简字段文字、减少条目数量，务必输出结构完整且闭合的 JSON。"
            : "上一次回答没有返回可解析的 JSON（可能为空/含解释/Markdown）。这次必须只输出一个合法 JSON 对象，不要 markdown，不要解释，不要空白输出。";
        if (isJsonIssue) {
          activeJsonMode = false;
        }
        args = {
          ...args,
          // Fast deterministic retry: low temperature, no JSON mode, no extras.
          ...(isJsonIssue ? { temperature: 0.3, jsonMode: false } : {}),
          system: `${args.system}\n\n${hint}（错误：${message}）`,
          user:
            isJsonIssue && typeof args.user === "string"
              ? `${args.user}\n\n${EMPTY_RETRY_SUFFIX}`
              : args.user,
        };
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new LlmParseError("LLM 未能生成合法 JSON");
}

export async function chatVision<T>(args: {
  system: string;
  prompt: string;
  imageDataUrl: string;
  schema: ZodType<T, z.ZodTypeDef, any>;
  timeoutMs?: number;
}): Promise<{ data: T; model: string; elapsedMs: number }> {
  const config = await resolveAiConfig();
  if (!config.apiKey) throw new LlmNotConfiguredError();
  const started = Date.now();
  const data = await chatJson({
    system: args.system,
    user: [
      { type: "text", text: args.prompt },
      {
        type: "image_url",
        image_url: { url: args.imageDataUrl, detail: "high" },
      },
    ],
    schema: args.schema,
    model: config.visionModel,
    temperature: 0.05,
    maxTokens: 1200,
    timeoutMs: args.timeoutMs ?? 20_000,
    repairAttempts: 0,
  });
  return { data, model: config.visionModel, elapsedMs: Date.now() - started };
}

const TavilyResultSchema = z.object({
  results: z
    .array(
      z.object({
        title: z.string().optional(),
        url: z.string().optional(),
        content: z.string().optional(),
        score: z.number().optional(),
      }),
    )
    .optional(),
});

export async function searchWeb(
  query: string,
  maxResults = 5,
): Promise<AiResearchHit[]> {
  const config = await resolveAiConfig();
  if (!config.tavilyKey) return [];
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: config.tavilyKey,
        query,
        search_depth: "basic",
        include_answer: true,
        max_results: maxResults,
      }),
      // Tavily is a latency optimisation, never a blocker: hard 3.5s cap.
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return [];
    const parsed = TavilyResultSchema.parse(await response.json());
    return (parsed.results ?? [])
      .filter((hit) => hit.title && hit.url)
      .map((hit) => ({
        title: hit.title ?? "",
        url: hit.url ?? "",
        content: (hit.content ?? "").slice(0, 1400),
      }));
  } catch (error) {
    console.warn("[ai] Tavily search failed", error);
    return [];
  }
}

export function researchToContext(hits: AiResearchHit[]) {
  if (!hits.length) return "（无联网检索结果，请使用你自身的知识库，并避免编造精确数字。）";
  return hits
    .map(
      (hit, index) =>
        `[${index + 1}] ${hit.title}\nURL: ${hit.url}\n${hit.content}`,
    )
    .join("\n\n");
}

export function aiErrorMessage(error: unknown): { message: string; code?: string } {
  if (error instanceof LlmNotConfiguredError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof LlmTruncatedError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof LlmRequestError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof LlmParseError) {
    return { message: error.message, code: error.code };
  }
  return {
    message: error instanceof Error ? error.message : "AI 生成失败",
    code: "AI_UNKNOWN",
  };
}
