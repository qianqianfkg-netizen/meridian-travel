"use client";

import * as React from "react";
import {
  ArrowRight,
  Check,
  Globe2,
  Lock,
  Plus,
  Target,
  X,
} from "lucide-react";
import type { CountryBriefing } from "@/types/schema";
import type { TripMode } from "@/store/useTripStore";
import { flagEmoji } from "@/lib/briefings";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export type TripBuilderSelection = {
  mode: TripMode;
  countries: string[];
};

function normalise(value: string) {
  return value.trim().toLowerCase();
}

export function TripBuilderDialog({
  open,
  onOpenChange,
  active,
  briefings,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active: CountryBriefing;
  briefings: CountryBriefing[];
  onCreate: (selection: TripBuilderSelection) => void;
}) {
  const primary = active.countryName;
  const [mode, setMode] = React.useState<TripMode>("single");
  const [companions, setCompanions] = React.useState<string[]>([]);
  const [query, setQuery] = React.useState("");
  const [hint, setHint] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setMode("single");
    setCompanions([]);
    setQuery("");
    setHint(null);
  }, [open, active.countryCode]);

  const recommendations = React.useMemo(() => {
    const selected = new Set(
      [primary, ...companions].map((country) => normalise(country)),
    );
    const seen = new Set<string>();
    return briefings
      .flatMap((briefing) => {
        const key = normalise(briefing.countryName);
        if (selected.has(key) || seen.has(key)) return [];
        seen.add(key);
        return [briefing];
      })
      .slice(0, 10);
  }, [briefings, primary, companions]);

  function resolveCountry(value: string) {
    const raw = value.trim();
    if (!raw) return null;
    const needle = normalise(raw);
    return (
      briefings.find(
        (briefing) =>
          normalise(briefing.countryName) === needle ||
          normalise(briefing.countryCode) === needle ||
          (briefing.nameEn ? normalise(briefing.nameEn) === needle : false),
      )?.countryName ?? raw
    );
  }

  function addCompanion(value: string) {
    const country = resolveCountry(value);
    if (!country) return;
    if (normalise(country) === normalise(primary)) {
      setHint("第一站已经锁定为当前国家，请添加其他国家。");
      return;
    }
    if (
      companions.some((item) => normalise(item) === normalise(country))
    ) {
      setHint(`「${country}」已经在联游名单里了。`);
      return;
    }
    setCompanions((previous) => [...previous, country]);
    setQuery("");
    setHint(null);
  }

  function removeCompanion(country: string) {
    setCompanions((previous) =>
      previous.filter((item) => normalise(item) !== normalise(country)),
    );
    setHint(null);
  }

  function confirm() {
    if (mode === "multi" && companions.length === 0) {
      setHint("多国联游至少需要再添加 1 个同行国家。");
      return;
    }
    const countries =
      mode === "multi" ? [primary, ...companions] : [primary];
    onCreate({ mode, countries });
    onOpenChange(false);
  }

  const canCreate = mode === "single" || companions.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="trip-builder-dialog"
        className="max-w-[560px] gap-0 overflow-y-auto p-0"
      >
        <div className="border-b border-border/70 bg-gradient-to-br from-card to-muted/30 px-6 pb-5 pt-6">
          <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-clay">
            New journey / 新建行程
          </span>
          <DialogHeader className="mt-2">
            <DialogTitle className="font-display-serif text-[26px] font-bold tracking-tight">
              把阅读变成一条路线
            </DialogTitle>
            <DialogDescription className="text-[12px]">
              选择单国深度，或把几个国家串成一次跨国联游。
              未生成的同行国家会在后台静默补齐，不会阻塞跳转。
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="trip-mode-single"
              aria-pressed={mode === "single"}
              onClick={() => {
                setMode("single");
                setHint(null);
              }}
              className={cn(
                "relative rounded-xl border p-4 text-left transition-all",
                mode === "single"
                  ? "border-clay/50 bg-clay/[0.06] shadow-sm"
                  : "border-border bg-background/40 hover:border-foreground/20",
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-lg",
                    mode === "single"
                      ? "bg-clay/12 text-clay"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Target className="h-4 w-4" strokeWidth={1.7} />
                </span>
                {mode === "single" ? (
                  <Check className="h-3.5 w-3.5 text-clay" />
                ) : null}
              </span>
              <span className="mt-3 block text-[13px] font-semibold">
                🎯 单独创建
              </span>
              <span className="mt-1 block text-[10px] leading-relaxed text-muted-foreground">
                仅以「{primary}」创建一条 4 天草稿，适合深度单国。
              </span>
            </button>

            <button
              type="button"
              data-testid="trip-mode-multi"
              aria-pressed={mode === "multi"}
              onClick={() => {
                setMode("multi");
                setHint(null);
              }}
              className={cn(
                "relative rounded-xl border p-4 text-left transition-all",
                mode === "multi"
                  ? "border-sky/50 bg-sky/[0.06] shadow-sm"
                  : "border-border bg-background/40 hover:border-foreground/20",
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-lg",
                    mode === "multi"
                      ? "bg-sky/12 text-sky"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Globe2 className="h-4 w-4" strokeWidth={1.7} />
                </span>
                {mode === "multi" ? (
                  <Check className="h-3.5 w-3.5 text-sky" />
                ) : null}
              </span>
              <span className="mt-3 block text-[13px] font-semibold">
                🌏 多国行程
              </span>
              <span className="mt-1 block text-[10px] leading-relaxed text-muted-foreground">
                以「{primary}」为第一站，串起一次跨国联游。
              </span>
            </button>
          </div>

          {mode === "multi" ? (
            <div
              data-testid="trip-multi-panel"
              className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
                  Route
                </span>
                <span
                  data-testid="trip-primary-chip"
                  className="inline-flex items-center gap-1.5 rounded-full border border-clay/25 bg-clay/[0.08] px-2.5 py-1 text-[11px] text-clay"
                >
                  <span aria-hidden>{flagEmoji(active.countryCode)}</span>
                  {primary}
                  <Lock className="h-2.5 w-2.5 opacity-60" />
                </span>
                {companions.map((country) => (
                  <span
                    key={country}
                    data-testid={`trip-companion-chip-${country}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky/25 bg-sky/[0.07] px-2.5 py-1 text-[11px] text-foreground/85"
                  >
                    {flagEmoji(
                      briefings.find(
                        (briefing) => briefing.countryName === country,
                      )?.countryCode ?? "",
                    )}
                    {country}
                    <button
                      type="button"
                      aria-label={`移除${country}`}
                      onClick={() => removeCompanion(country)}
                      className="grid h-4 w-4 place-items-center rounded-full text-muted-foreground/60 transition-colors hover:bg-sky/15 hover:text-foreground"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/70 pl-3 pr-1">
                <Plus className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                <input
                  data-testid="trip-companion-input"
                  aria-label="添加同行国家"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCompanion(query);
                    }
                  }}
                  placeholder="输入国家名，回车添加为同行国家…"
                  className="h-9 min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:text-muted-foreground/55"
                />
                <button
                  type="button"
                  data-testid="trip-companion-add"
                  onClick={() => addCompanion(query)}
                  disabled={!query.trim()}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-foreground px-2.5 text-[10px] font-medium text-background disabled:opacity-35"
                >
                  <Plus className="h-2.5 w-2.5" />
                  添加
                </button>
              </div>

              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  已缓存推荐
                </p>
                {recommendations.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {recommendations.map((briefing) => (
                      <button
                        key={briefing.countryCode}
                        type="button"
                        data-testid={`trip-recommend-${briefing.countryCode}`}
                        onClick={() => addCompanion(briefing.countryName)}
                        className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/60 px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:border-sky/30 hover:text-foreground"
                      >
                        <span className="text-[10px]" aria-hidden>
                          {flagEmoji(briefing.countryCode)}
                        </span>
                        {briefing.countryName}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[10px] text-muted-foreground/70">
                    暂无其他缓存国家，直接输入国家名即可。
                  </p>
                )}
              </div>

              {companions.length === 0 ? (
                <p
                  data-testid="trip-multi-hint"
                  className="rounded-lg bg-amber-500/[0.08] px-2.5 py-1.5 text-[9.5px] text-amber-700 dark:text-amber-400"
                >
                  至少再添加 1 个同行国家，才能创建跨国联游。
                </p>
              ) : null}

              <p className="text-[9px] leading-relaxed text-muted-foreground/70">
                未生成的国家会以 Dossiers 占位形式立即出现，并在后台调用
                <code className="mx-1 rounded bg-muted px-1 py-0.5 font-mono text-[8px]">
                  POST /api/briefing
                </code>
                静默补齐，不影响你继续排行程。
              </p>
            </div>
          ) : null}

          {hint ? (
            <p
              data-testid="trip-builder-hint"
              className="rounded-lg bg-amber-500/[0.08] px-3 py-2 text-[10px] text-amber-700 dark:text-amber-400"
            >
              {hint}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border/70 bg-muted/20 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-muted-foreground/70">
            {mode === "multi"
              ? companions.length > 0
                ? `${companions.length + 1} 国 · 跨国联游`
                : "待添加同行国家"
              : `${primary} · 单国深度`}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-[11px]"
            >
              取消
            </Button>
            <Button
              type="button"
              data-testid="trip-create-confirm"
              variant="clay"
              size="sm"
              onClick={confirm}
              disabled={!canCreate}
              className="gap-1.5 text-[11px]"
            >
              {mode === "multi" ? "创建联游行程" : "创建单国行程"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
