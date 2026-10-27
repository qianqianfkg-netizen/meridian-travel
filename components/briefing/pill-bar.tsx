"use client";

import * as React from "react";
import { Loader2, Plus, Search, Sparkles, X } from "lucide-react";
import type { CountryBriefing } from "@/types/schema";
import { flagEmoji } from "@/lib/briefings";
import { cn } from "@/lib/utils";

type DossierPill = {
  countryName: string;
  countryCode?: string;
  briefing?: CountryBriefing;
};

export function BriefingPills({
  briefings,
  dossierCountries,
  activeId,
  generating,
  progress,
  offline,
  onSelect,
  onRemove,
  onAdd,
}: {
  briefings: CountryBriefing[];
  /** Enabled Dossiers, including placeholders awaiting a background dossier. */
  dossierCountries: string[];
  activeId: string;
  generating: boolean;
  progress: string;
  offline: boolean;
  onSelect: (countryName: string) => void;
  onRemove: (countryName: string) => void;
  onAdd: (query: string) => Promise<boolean>;
}) {
  const [query, setQuery] = React.useState("");

  const pills = React.useMemo<DossierPill[]>(() => {
    const byName = new Map(
      briefings.map((briefing) => [
        briefing.countryName.trim().toLowerCase(),
        briefing,
      ]),
    );
    const byCode = new Map(
      briefings.map((briefing) => [
        briefing.countryCode.trim().toLowerCase(),
        briefing,
      ]),
    );
    const names =
      dossierCountries.length > 0
        ? dossierCountries
        : briefings.map((briefing) => briefing.countryName);
    return names.map((name) => {
      const briefing =
        byName.get(name.trim().toLowerCase()) ??
        byCode.get(name.trim().toLowerCase());
      return {
        countryName: briefing?.countryName ?? name,
        countryCode: briefing?.countryCode,
        briefing,
      };
    });
  }, [briefings, dossierCountries]);

  async function submit() {
    const value = query.trim();
    if (!value || generating) return;
    const ok = await onAdd(value);
    if (ok) setQuery("");
  }

  return (
    <section
      data-testid="briefing-pills"
      className="sticky top-16 z-30 -mx-5 mt-4 border-y border-border/70 bg-background/90 px-5 py-2 backdrop-blur-xl lg:-mx-8 lg:px-8"
    >
      <div className="mx-auto max-w-[1680px]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden shrink-0 font-mono text-[8px] uppercase tracking-[0.2em] text-muted-foreground sm:block">
            Dossiers
          </span>
          <span className="hidden shrink-0 font-mono text-[9px] text-muted-foreground/50 sm:block">
            {String(pills.length).padStart(2, "0")}
          </span>
          <div className="thin-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
            {pills.map((pill, index) => {
              const active = pill.briefing?.id === activeId;
              const code = pill.countryCode;
              const testKey = code ?? pill.countryName;
              return (
                <div
                  key={`${pill.countryName}-${index}`}
                  className={cn(
                    "group flex shrink-0 items-center rounded-full border transition-all duration-200",
                    active
                      ? "border-foreground/20 bg-card shadow-sm"
                      : pill.briefing
                        ? "border-border/70 bg-card/40 hover:border-foreground/15 hover:bg-card/70"
                        : "border-dashed border-border/80 bg-muted/30",
                  )}
                >
                  <button
                    type="button"
                    data-testid={`briefing-pill-${testKey}`}
                    aria-pressed={active}
                    onClick={() => onSelect(pill.countryName)}
                    title={
                      pill.briefing
                        ? `阅读${pill.countryName}风物志`
                        : `${pill.countryName}的风物志正在后台补齐`
                    }
                    className="flex h-7 items-center gap-1.5 rounded-l-full pl-2.5 pr-1 text-left"
                  >
                    <span className="text-[12px] leading-none" aria-hidden>
                      {code ? flagEmoji(code) : "🌍"}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        active ? "text-foreground" : "text-foreground/75",
                      )}
                    >
                      {pill.countryName}
                    </span>
                    {code ? (
                      <span className="rounded bg-muted px-1 py-0.5 font-mono text-[7px] tracking-wider text-muted-foreground">
                        {code}
                      </span>
                    ) : (
                      <Loader2 className="h-2.5 w-2.5 animate-spin text-muted-foreground/60" />
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid={`briefing-pill-remove-${testKey}`}
                    aria-label={`移除${pill.countryName}`}
                    disabled={pills.length <= 1}
                    onClick={() => onRemove(pill.countryName)}
                    className={cn(
                      "mr-1 grid h-4 w-4 place-items-center rounded-full text-muted-foreground/40 transition-colors hover:bg-clay/10 hover:text-clay",
                      "disabled:cursor-not-allowed disabled:opacity-20",
                      active && "text-muted-foreground/70",
                    )}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <div className="flex w-full items-center gap-1.5 rounded-full border border-border bg-background/70 pl-2.5 pr-1 sm:w-[330px]">
            <Search className="h-3 w-3 shrink-0 text-muted-foreground/60" />
            <input
              data-testid="briefing-add-input"
              aria-label="搜索并添加国家"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
              placeholder="输入国家名，如 肯尼亚、老挝、秘鲁…"
              className="h-7 min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:text-muted-foreground/55"
            />
            <button
              type="button"
              data-testid="briefing-add-button"
              onClick={() => void submit()}
              disabled={generating || !query.trim()}
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-foreground px-2.5 text-[10px] font-medium text-background transition-opacity disabled:opacity-35"
            >
              {generating ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Plus className="h-2.5 w-2.5" />
              )}
              添加国家
            </button>
          </div>

          <span
            className={cn(
              "hidden shrink-0 items-center gap-1 rounded-full border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.08em] md:flex",
              offline
                ? "border-amber-500/25 bg-amber-500/[0.05] text-amber-700 dark:text-amber-400"
                : "border-moss/25 bg-moss/[0.06] text-moss",
            )}
          >
            {offline ? "📦 离线档案" : <Sparkles className="h-2.5 w-2.5" />}
            {offline ? "演示模式" : "AI 实时"}
          </span>

          <div className="ml-auto flex min-w-0 items-center gap-1.5 text-[10px]">
            {generating ? (
              <>
                <Loader2 className="h-3 w-3 shrink-0 animate-spin text-clay" />
                <span
                  data-testid="briefing-progress"
                  className="truncate text-clay"
                >
                  {progress}
                </span>
              </>
            ) : (
              <span
                data-testid="briefing-mode"
                className="flex min-w-0 items-center gap-1.5 text-muted-foreground/80"
              >
                {offline ? (
                  <>
                    <span className="h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                    <span className="truncate">
                      📦 离线演示档案（配置 LLM_API_KEY 可解锁全球任意国家实时深度生成）
                    </span>
                  </>
                ) : (
                  <>
                    <span className="h-1 w-1 shrink-0 rounded-full bg-moss" />
                    <span className="truncate">
                      实时生成已开启 · Tavily 联网检索 + LLM 深度长文 · 结果写入缓存
                    </span>
                  </>
                )}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
