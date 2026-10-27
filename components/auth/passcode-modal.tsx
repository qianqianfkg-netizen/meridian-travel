"use client";

import * as React from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasscodeModalProps = {
  open: boolean;
  unlocked: boolean;
  error: string | null;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (passcode: string) => Promise<{ ok: boolean; message?: string }>;
  onLock: () => void;
};

export function PasscodeModal({
  open,
  unlocked,
  error,
  pending,
  onCancel,
  onSubmit,
  onLock,
}: PasscodeModalProps) {
  const [value, setValue] = React.useState("");
  const [visible, setVisible] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setValue("");
    setVisible(false);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending || value.trim().length === 0) return;
    await onSubmit(value.trim());
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent
        data-testid="passcode-modal"
        className="glass max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[430px] gap-0 overflow-hidden rounded-[22px] border-border/60 bg-card/80 p-0 shadow-float backdrop-blur-2xl"
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-clay via-amber-400/70 to-moss" />

        <div className="relative px-7 pb-7 pt-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-clay/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-moss/10 blur-3xl"
          />

          <DialogHeader className="relative">
            <div className="mb-4 flex items-center gap-3">
              <span
                className={cn(
                  "relative grid h-11 w-11 place-items-center rounded-2xl border shadow-sm",
                  unlocked
                    ? "border-moss/30 bg-moss/10 text-moss"
                    : "border-clay/25 bg-clay/10 text-clay",
                )}
              >
                {unlocked ? (
                  <Unlock className="h-[18px] w-[18px]" strokeWidth={1.7} />
                ) : (
                  <Lock className="h-[18px] w-[18px]" strokeWidth={1.7} />
                )}
                <span
                  className={cn(
                    "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-card",
                    unlocked ? "bg-moss" : "bg-clay",
                  )}
                />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-muted-foreground">
                  Meridian · Inner Beta
                </p>
                <DialogTitle className="mt-1 text-[19px] tracking-tight">
                  {unlocked ? "内测权限已解锁" : "输入内测邀请口令"}
                </DialogTitle>
              </div>
            </div>
            <DialogDescription className="text-[11px] leading-relaxed">
              {unlocked
                ? "这台设备已经持有 30 天有效的解锁凭证，可以直接使用 AI 生成与云端保存。"
                : "AI 生成、攻略拆解与云端行囊仅对受邀朋友开放。口令只用于本次内测，不会写入浏览器明文。"}
            </DialogDescription>
          </DialogHeader>

          {unlocked ? (
            <div className="relative mt-6 space-y-4" data-testid="passcode-unlocked">
              <div className="flex items-start gap-2.5 rounded-xl border border-moss/25 bg-moss/[0.06] px-3.5 py-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-moss" />
                <div className="min-w-0 text-[10px] leading-relaxed text-moss">
                  <p className="font-medium">🔓 已解锁 · 有效期内无需重复输入</p>
                  <p className="mt-0.5 text-moss/80">
                    凭证保存在 HttpOnly Cookie，有效期 30 天；更换口令会立即失效。
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="passcode-lock"
                  onClick={onLock}
                  className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  <Lock className="h-3 w-3" />
                  锁定此设备
                </button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-[11px]"
                  onClick={onCancel}
                >
                  继续使用
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="relative mt-6 space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="passcode-input"
                    className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground"
                  >
                    Access Passcode
                  </label>
                  <span className="inline-flex items-center gap-1 font-mono text-[8px] text-muted-foreground/60">
                    <KeyRound className="h-2.5 w-2.5" />
                    30 DAYS
                  </span>
                </div>
                <div className="relative">
                  <Input
                    id="passcode-input"
                    ref={inputRef}
                    data-testid="passcode-input"
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    placeholder="请输入内测邀请口令"
                    autoComplete="current-password"
                    spellCheck={false}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "passcode-error" : undefined}
                    className={cn(
                      "h-11 rounded-xl border-border/80 bg-background/60 pr-11 font-mono text-[13px] tracking-[0.08em] shadow-inner",
                      error ? "border-destructive/50 focus-visible:ring-destructive/20" : "",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setVisible((current) => !current)}
                    aria-label={visible ? "隐藏口令" : "显示口令"}
                    className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {visible ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {error ? (
                <p
                  id="passcode-error"
                  data-testid="passcode-error"
                  role="alert"
                  className="flex items-center gap-1.5 rounded-lg border border-destructive/25 bg-destructive/[0.06] px-3 py-2 text-[10px] leading-relaxed text-destructive"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  {error}
                </p>
              ) : null}

              <Button
                type="submit"
                variant="clay"
                data-testid="passcode-submit"
                loading={pending}
                disabled={pending || value.trim().length === 0}
                className="h-10 w-full gap-1.5 rounded-xl text-[12px]"
              >
                {pending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                解锁并继续刚才的操作
              </Button>

              <p className="text-center text-[9px] leading-relaxed text-muted-foreground/70">
                服务端使用常量时间比对；浏览器只保存 30 天的 HttpOnly Cookie。
              </p>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
