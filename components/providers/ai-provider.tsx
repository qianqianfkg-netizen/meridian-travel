"use client";

import * as React from "react";
import {
  Check,
  Cpu,
  Loader2,
  PlugZap,
  RotateCcw,
  Settings2,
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

const emptyStatus: AiEngineStatus = {
  configured: false,
  vision: false,
  tavily: false,
  source: "none",
};

function sourceLabel(source: AiEngineStatus["source"]) {
  if (source === "runtime") return "本机弹窗配置";
  if (source === "env") return "环境变量";
  return "未配置";
}

export function AiProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<AiEngineStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch("/api/ai/status", { cache: "no-store" });
      if (!response.ok) throw new Error("status request failed");
      setStatus((await response.json()) as AiEngineStatus);
    } catch {
      setStatus(emptyStatus);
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
    setBaseUrl(status?.baseUrl ?? "");
    setModel(status?.model ?? "");
    setVisionModel(status?.visionModel ?? "");
    setApiKey("");
    setTavilyKey("");
    setTestResult(null);
  }, [open, status]);

  const configured = Boolean(status?.configured);

  async function persist(): Promise<AiEngineStatus | null> {
    const response = await fetch("/api/ai/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: baseUrl || undefined,
        model: model || undefined,
        visionModel: visionModel || undefined,
        apiKey: apiKey || undefined,
        tavilyKey: tavilyKey || undefined,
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
    await refresh();
    return data as AiEngineStatus;
  }

  async function saveAndTest() {
    setSaving(true);
    setTesting(true);
    setTestResult(null);
    try {
      const next = await persist();
      if (!next?.configured) {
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
      await fetch("/api/ai/config", { method: "DELETE" });
      await refresh();
      toast.success("已清除本机运行时配置", {
        description: "如果环境变量中仍有 Key，会继续使用环境变量。",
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
                  ? `${sourceLabel(status?.source ?? "none")} · ${status?.provider ?? ""} · ${status?.model ?? ""}`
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
            <Field label="LLM_BASE_URL" hint="例如 https://api.openai.com/v1 或 https://api.deepseek.com">
              <Input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                aria-label="LLM Base URL"
                placeholder="https://api.openai.com/v1"
                className="h-9 font-mono text-[11px]"
              />
            </Field>
            <Field label="LLM_API_KEY" hint={configured ? `当前：${status?.keyHint ?? "已配置"} · 留空则保持不变` : "Key 只写入本机 .data/ai-runtime.json，不会返回浏览器"}>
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
              <Field label="LLM_MODEL" hint="文本生成">
                <Input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  aria-label="LLM Model"
                  placeholder="gpt-4o-mini"
                  className="h-9 font-mono text-[11px]"
                />
              </Field>
              <Field label="LLM_VISION_MODEL" hint="票据 Vision">
                <Input
                  value={visionModel}
                  onChange={(event) => setVisionModel(event.target.value)}
                  aria-label="LLM Vision Model"
                  placeholder="gpt-4o-mini"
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
              本地优先：API Key 只保存在当前机器的服务端文件中，前端只拿到掩码。
              使用环境变量部署时，弹窗配置会覆盖环境变量；点击「清除本机配置」可恢复使用 env。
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
