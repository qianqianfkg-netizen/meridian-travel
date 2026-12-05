"use client";

import * as React from "react";
import {
  Check,
  Cpu,
  Loader2,
  PlugZap,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { AiEngineStatus } from "@/types/ai";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  isDeepSeekBaseUrl,
  isDefaultModelPreset,
  suggestedModelFor,
} from "@/lib/ai-runtime";
import {
  clearClientAiRuntime,
  installAiRuntimeFetch,
  readClientAiRuntime,
  saveClientAiRuntime,
} from "@/lib/ai-runtime-client";

type AiContextValue = {
  status: AiEngineStatus | null;
  loading: boolean;
  refresh: () => Promise<void>;
  openSettings: () => void;
  closeSettings: () => void;
};

const AiContext = React.createContext<AiContextValue | null>(null);

export function useAi() {
  const context = React.useContext(AiContext);
  if (!context) {
    throw new Error("useAi must be used inside <AiProvider>");
  }
  return context;
}

const SERVER_RUNTIME_CONFIG_ROUTE_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_SERVER_AI_CONFIG === "true";

const emptyStatus: AiEngineStatus = {
  configured: false,
  vision: false,
  tavily: false,
  source: "none",
};

function sourceLabel(source: AiEngineStatus["source"]) {
  if (source === "runtime") return "浏览器弹窗配置";
  if (source === "env") return "环境变量";
  return "未配置";
}

/**
 * The server status already takes request headers into account, but on a
 * cold serverless instance the very first `/api/ai/status` call may land
 * before the fetch wrapper is installed. Merge the browser-side BYOK config
 * into the status so the UI never regresses to "演示模式" while a key exists.
 */
function mergeStatusWithClient(
  server: AiEngineStatus | null,
): AiEngineStatus | null {
  const runtime = readClientAiRuntime();
  if (!server || !runtime) return server;

  const apiKey = runtime.apiKey?.trim();
  const model = runtime.model?.trim();
  const visionModel = runtime.visionModel?.trim();
  const tavilyKey = runtime.tavilyKey?.trim();

  return {
    ...server,
    configured: Boolean(apiKey) || server.configured,
    vision: Boolean(apiKey && (visionModel || model)) || server.vision,
    tavily: Boolean(tavilyKey) || server.tavily,
    source: apiKey ? "runtime" : server.source,
    visionReady:
      Boolean(apiKey && (visionModel || model)) || Boolean(server.visionReady),
  };
}

export function AiProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<AiEngineStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);

  // Install the BYOK header forwarder before the first status request so a
  // cold serverless instance sees the browser config immediately.
  React.useEffect(() => installAiRuntimeFetch(), []);

  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch("/api/ai/status", { cache: "no-store" });
      if (!response.ok) throw new Error("status request failed");
      const server = (await response.json()) as AiEngineStatus;
      setStatus(mergeStatusWithClient(server));
    } catch {
      setStatus(mergeStatusWithClient(emptyStatus));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = React.useMemo(
    () => ({
      status,
      loading,
      refresh,
      openSettings: () => setOpen(true),
      closeSettings: () => setOpen(false),
    }),
    [status, loading, refresh],
  );

  return (
    <AiContext.Provider value={value}>
      {children}
      <AiSettingsDialog open={open} onOpenChange={setOpen} />
    </AiContext.Provider>
  );
}

function AiSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { status, loading, refresh } = useAi();
  const [baseUrl, setBaseUrl] = React.useState("");
  const [apiKey, setApiKey] = React.useState("");
  const [model, setModel] = React.useState("");
  const [visionBaseUrl, setVisionBaseUrl] = React.useState("");
  const [visionApiKey, setVisionApiKey] = React.useState("");
  const [visionModel, setVisionModel] = React.useState("");
  const [tavilyKey, setTavilyKey] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const runtime = readClientAiRuntime();
    setBaseUrl(runtime?.baseUrl ?? "");
    setModel(runtime?.model ?? "");
    setVisionBaseUrl(runtime?.visionBaseUrl ?? "");
    setVisionApiKey("");
    setVisionModel(runtime?.visionModel ?? "");
    setApiKey("");
    setTavilyKey("");
    setTestResult(null);
  }, [open]);

  const configured = Boolean(status?.configured);
  const suggestedModel = suggestedModelFor(baseUrl);
  const deepSeekPreset = isDeepSeekBaseUrl(baseUrl);
  // DeepSeek reasoning models are auto-mapped server-side; surface that fact.
  const reasoningModelName = /reasoner|flash|r1|thinking/i.test(model);

  function handleBaseUrlChange(value: string) {
    const previousSuggestion = suggestedModelFor(baseUrl);
    const nextSuggestion = suggestedModelFor(value);
    setBaseUrl(value);
    setModel((current) => {
      const trimmed = current.trim();
      if (!trimmed) return nextSuggestion;
      if (isDefaultModelPreset(trimmed) && trimmed === previousSuggestion) {
        return nextSuggestion;
      }
      return current;
    });
  }

  async function persist(): Promise<AiEngineStatus | null> {
    const persistedBaseUrl = baseUrl.trim();
    const persistedModel = model.trim() || suggestedModelFor(persistedBaseUrl);
    const persistedVisionBaseUrl = visionBaseUrl.trim();
    const persistedVision = visionModel.trim();
    const nextClientRuntime = {
      baseUrl: persistedBaseUrl,
      model: persistedModel,
      visionBaseUrl: persistedVisionBaseUrl,
      visionModel: persistedVision,
      visionApiKey: visionApiKey.trim() || undefined,
      apiKey: apiKey.trim() || undefined,
      tavilyKey: tavilyKey.trim() || undefined,
    };
    if (SERVER_RUNTIME_CONFIG_ROUTE_ENABLED) {
      const response = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: persistedBaseUrl || undefined,
          model: persistedModel || undefined,
          visionBaseUrl: persistedVisionBaseUrl || undefined,
          visionModel: persistedVision || undefined,
          visionApiKey: visionApiKey.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          tavilyKey: tavilyKey.trim() || undefined,
        }),
      });
      const data = (await response.json()) as
        | AiEngineStatus
        | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in data ? data.error ?? "保存失败" : "保存失败",
        );
      }
    }
    saveClientAiRuntime(nextClientRuntime);
    await refresh();
    return null;
  }

  async function saveAndTest() {
    setSaving(true);
    setTesting(true);
    setTestResult(null);
    try {
      await persist();
      if (!status && !readClientAiRuntime()?.apiKey?.trim()) {
        setTestResult({
          ok: false,
          message: "还没有可用的 API Key。保存后仍需填入 Key 才会启用实时引擎。",
        });
        return;
      }
      const response = await fetch("/api/ai/test", { method: "POST" });
      const result = (await response.json()) as {
        ok?: boolean;
        latencyMs?: number;
        model?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        setTestResult({
          ok: false,
          message: result.error ?? "连接测试失败",
        });
        toast.error("AI 连接测试失败", { description: result.error });
        return;
      }
      setTestResult({
        ok: true,
        message: `${result.message ?? "连接成功"} · ${result.model ?? ""}`,
        latencyMs: result.latencyMs,
      });
      toast.success("AI 实时引擎已就绪", {
        description: `${result.latencyMs ?? 0} ms · ${result.model ?? ""}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "配置失败";
      setTestResult({ ok: false, message });
      toast.error(message);
    } finally {
      setSaving(false);
      setTesting(false);
    }
  }

  async function clearRuntime() {
    setSaving(true);
    try {
      clearClientAiRuntime();
      if (SERVER_RUNTIME_CONFIG_ROUTE_ENABLED) {
        const response = await fetch("/api/ai/config", { method: "DELETE" });
        if (!response.ok) throw new Error("清除服务端配置失败");
      }
      await refresh();
      toast.success("已清除本机运行时配置", {
        description: "浏览器中的 BYOK 配置已清空；环境变量仍然有效。",
      });
      setTestResult(null);
    } catch {
      toast.error("清除失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[620px] gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-muted text-clay">
              <Cpu className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-[17px]">AI 引擎</DialogTitle>
              <DialogDescription className="mt-0.5 text-[11px]">
                接入任意 OpenAI-compatible 端点；未配置时自动回退演示内容。
              </DialogDescription>
            </div>
            <Badge
              variant={configured ? "moss" : "outline"}
              className="ml-auto mr-5 font-mono text-[8px]"
            >
              {loading
                ? "检测中"
                : configured
                  ? "🟢 实时"
                  : "🟡 演示"}
            </Badge>
          </div>
        </DialogHeader>

        <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/30 p-3">
            <span
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                configured ? "bg-moss" : "bg-amber-500",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium">
                {configured ? "AI 实时引擎已就绪" : "演示模式，未配置 API Key"}
              </p>
              <p className="mt-0.5 truncate font-mono text-[8px] text-muted-foreground">
                {configured
                  ? `${sourceLabel(status?.source ?? "none")} · 已就绪`
                  : "所有生成接口将使用内置高质量演示内容。填入 Key 后立即切换。"}
              </p>
            </div>
            {configured ? (
              <span className="flex items-center gap-1 font-mono text-[8px] text-moss">
                <Check className="h-3 w-3" />
                {status?.vision ? "VISION" : "TEXT"}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3.5">
            <Field
              label="LLM_BASE_URL"
              hint={
                deepSeekPreset
                  ? "已识别 DeepSeek 端点"
                  : "例如 https://api.openai.com/v1 或 https://api.deepseek.com"
              }
            >
              <Input
                value={baseUrl}
                onChange={(event) => handleBaseUrlChange(event.target.value)}
                aria-label="LLM Base URL"
                placeholder="https://api.openai.com/v1"
                className="h-9 font-mono text-[11px]"
              />
            </Field>
            <Field
              label="LLM_API_KEY"
              hint={
                configured
                  ? "当前：已配置 · 留空则保持不变"
                  : "保存在浏览器 localStorage，随请求 Header 透传（BYOK）"
              }
            >
              <Input
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                aria-label="LLM API Key"
                placeholder={configured ? "留空以沿用现有 Key" : "sk-..."}
                autoComplete="off"
                className="h-9 font-mono text-[11px]"
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="LLM_MODEL"
                hint={
                  deepSeekPreset && reasoningModelName
                    ? "推理模型会自动降级为 deepseek-chat，避免思考耗尽 token"
                    : deepSeekPreset
                      ? `DeepSeek 推荐 ${suggestedModel}`
                      : "文本生成"
                }
              >
                <Input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  aria-label="LLM Model"
                  placeholder={suggestedModel}
                  className="h-9 font-mono text-[11px]"
                />
              </Field>
              <Field label="LLM_VISION_MODEL" hint="票据 Vision · 留空跟随文本模型">
                <Input
                  value={visionModel}
                  onChange={(event) => setVisionModel(event.target.value)}
                  aria-label="LLM Vision Model"
                  placeholder={suggestedModel}
                  className="h-9 font-mono text-[11px]"
                />
              </Field>
              <Field label="LLM_VISION_BASE_URL" hint="可选 · 自定义 Vision 地址需独立 Key">
                <Input
                  value={visionBaseUrl}
                  onChange={(event) => setVisionBaseUrl(event.target.value)}
                  aria-label="LLM Vision Base URL"
                  placeholder="https://api.example.com/v1"
                  className="h-9 font-mono text-[11px]"
                />
              </Field>
              <Field label="LLM_VISION_API_KEY" hint="可选 · 自定义 Vision 地址必填，留空保持不变">
                <Input
                  type="password"
                  value={visionApiKey}
                  onChange={(event) => setVisionApiKey(event.target.value)}
                  aria-label="LLM Vision API Key"
                  autoComplete="off"
                  className="h-9 font-mono text-[11px]"
                />
              </Field>
            </div>
            <Field label="TAVILY_API_KEY" hint="可选 · 配置后先联网检索攻略与评价，再交给模型">
              <Input
                type="password"
                value={tavilyKey}
                onChange={(event) => setTavilyKey(event.target.value)}
                aria-label="Tavily API Key"
                placeholder={status?.tavily ? "已配置 · 留空保持不变" : "tvly-..."}
                autoComplete="off"
                className="h-9 font-mono text-[11px]"
              />
            </Field>
          </div>

          {testResult ? (
            <div
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-[10px] leading-relaxed",
                testResult.ok
                  ? "border-moss/25 bg-moss/[0.06] text-moss"
                  : "border-amber-500/25 bg-amber-500/[0.06] text-amber-700 dark:text-amber-400",
              )}
            >
              {testResult.ok ? (
                <PlugZap className="mt-0.5 h-3 w-3 shrink-0" />
              ) : (
                <X className="mt-0.5 h-3 w-3 shrink-0" />
              )}
              <span>
                {testResult.message}
                {testResult.latencyMs !== undefined
                  ? ` · ${testResult.latencyMs} ms`
                  : ""}
              </span>
            </div>
          ) : null}

          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
            <Shield className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
            <p className="text-[9px] leading-relaxed text-muted-foreground">
              本地优先（BYOK）：API Key 只保存在当前浏览器的 localStorage，并随同源请求 Header
              透传给服务端，前后端都只回传掩码。Vercel 等 Serverless 环境服务端仅缓存到
              /tmp/.data，冷启动不会丢失浏览器里的配置；「清除本机配置」会同时清空两端缓存并回退环境变量。
            </p>
          </div>
        </div>

        <DialogFooter className="items-center border-t border-border px-6 py-3 sm:justify-between">
          <div className="flex items-center gap-2">
            {status?.source === "runtime" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-[10px] text-muted-foreground"
                onClick={() => void clearRuntime()}
                disabled={saving}
              >
                <RotateCcw className="h-3 w-3" />
                清除本机配置
              </Button>
            ) : (
              <span className="hidden font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground/50 sm:block">
                OpenAI-compatible
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="clay"
              size="sm"
              className="gap-1.5"
              loading={saving || testing}
              onClick={() => void saveAndTest()}
            >
              {testing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              保存并测试
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="font-mono text-[8px] uppercase tracking-[0.13em]">
          {label}
        </Label>
        {hint ? (
          <span className="text-right text-[8px] text-muted-foreground/60">
            {hint}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}
