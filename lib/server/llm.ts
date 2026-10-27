import { z, type ZodType } from "zod";
import { resolveAiConfig } from "@/lib/server/ai-config";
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
};

type ChatChoice = {
  message?: {
    content?: string | Array<{ type?: string; text?: string }>;
  };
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

function parseJsonLoose(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const body = fenced?.[1] ?? trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new LlmParseError("模型未返回 JSON 对象");
  }
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    throw new LlmParseError("模型返回的 JSON 无法解析");
  }
}

async function callOnce<T>(
  args: ChatArgs<T>,
  jsonMode: boolean,
  extraMessages: Array<{ role: "user" | "assistant"; content: MessageContent }> = [],
): Promise<{ parsed: T; raw: string }> {
  const config = await resolveAiConfig();
  if (!config.apiKey) throw new LlmNotConfiguredError();
  const body = {
    model: args.model ?? config.model,
    messages: [
      { role: "system", content: args.system },
      ...extraMessages,
      { role: "user", content: args.user },
    ],
    temperature: args.temperature ?? 0.35,
    max_tokens: args.maxTokens ?? 4000,
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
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
  const raw = contentToText(choice?.message?.content);
  if (!raw.trim()) throw new LlmParseError("模型返回为空");
  let json: unknown;
  try {
    json = parseJsonLoose(raw);
  } catch (error) {
    throw error instanceof LlmParseError
      ? error
      : new LlmParseError("无法解析模型输出");
  }
  const validated = args.schema.safeParse(json);
  if (!validated.success) {
    throw new LlmParseError(
      validated.error.issues
        .slice(0, 4)
        .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
        .join("; "),
    );
  }
  return { parsed: validated.data, raw };
}

export async function chatJson<T>(args: ChatArgs<T>): Promise<T> {
  const repairAttempts = args.repairAttempts ?? 1;
  let lastError: unknown;
  for (let attempt = 0; attempt <= repairAttempts; attempt += 1) {
    try {
      const result = await callOnce(args, args.jsonMode ?? true);
      return result.parsed;
    } catch (error) {
      lastError = error;
      if (error instanceof LlmNotConfiguredError) throw error;
      if (error instanceof LlmRequestError) {
        // Some OpenAI-compatible providers reject response_format. Retry once
        // without JSON mode before surfacing the failure.
        if (args.jsonMode !== false && (error.status === 400 || error.status === 422)) {
          try {
            const result = await callOnce(args, false);
            return result.parsed;
          } catch (retryError) {
            lastError = retryError;
            if (retryError instanceof LlmRequestError) throw retryError;
          }
        } else {
          throw error;
        }
      }
      if (attempt < repairAttempts) {
        const message =
          error instanceof LlmParseError
            ? error.message
            : error instanceof Error
              ? error.message
              : "unknown error";
        args = {
          ...args,
          user:
            typeof args.user === "string"
              ? args.user
              : args.user,
          system: `${args.system}\n\n上一次回答未通过 JSON 校验（${message}）。这次必须只输出一个合法 JSON 对象，不要 markdown，不要解释。`,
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
      signal: AbortSignal.timeout(9000),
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
