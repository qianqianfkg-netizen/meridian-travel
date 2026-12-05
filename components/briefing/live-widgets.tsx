"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Coins,
  HandCoins,
  PhoneCall,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Stamp,
  UtensilsCrossed,
} from "lucide-react";
import type { CountryBriefing, FxSnapshot } from "@/types/schema";
import { currencyDigits, currencySymbol } from "@/lib/briefings";
import { needsFoodsRefresh } from "@/lib/briefing-food-utils";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Time helpers                                                        */
/* ------------------------------------------------------------------ */

const BEIJING = "Asia/Shanghai";

/**
 * A shared one-second tick that stops while the tab is hidden — a backgrounded
 * briefing page used to keep re-rendering three clocks forever.
 */
function useNow(interval = 1000) {
  const [now, setNow] = React.useState<Date | null>(null);
  React.useEffect(() => {
    let timer = 0;
    const tick = () => setNow(new Date());
    const stop = () => {
      if (timer) window.clearInterval(timer);
      timer = 0;
    };
    const start = () => {
      if (timer || document.visibilityState === "hidden") return;
      tick();
      timer = window.setInterval(tick, interval);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
      else start();
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [interval]);
  return now;
}

type ClockParts = {
  time: string;
  hour: number;
  date: string;
};

const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function clockParts(timeZone: string, now: Date): ClockParts {
  let formatter = clockFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("zh-CN", {
      timeZone,
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      month: "long",
      day: "numeric",
      weekday: "short",
    });
    clockFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(now);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(pick("hour")) % 24;
  return {
    time: `${String(hour).padStart(2, "0")}:${pick("minute")}:${pick("second")}`,
    hour,
    date: `${pick("month")}${pick("day")}日 · ${pick("weekday")}`,
  };
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

function offsetMinutes(timeZone: string, date: Date) {
  let formatter = offsetFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    offsetFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(date);
  const pick = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    pick("year"),
    pick("month") - 1,
    pick("day"),
    pick("hour") % 24,
    pick("minute"),
    pick("second"),
  );
  return Math.round((asUtc - date.getTime()) / 60_000);
}

function diffLabel(destination: string, now: Date) {
  const diff = offsetMinutes(destination, now) - offsetMinutes(BEIJING, now);
  if (diff === 0) return "与北京时间同步";
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const suffix = mins ? ` ${mins} 分` : "";
  return `比北京时间${diff > 0 ? "快" : "慢"} ${hours} 小时${suffix}`;
}

/* ------------------------------------------------------------------ */
/* Dual clock                                                          */
/* ------------------------------------------------------------------ */

export function DualClock({ briefing }: { briefing: CountryBriefing }) {
  const now = useNow();
  const local = now ? clockParts(BEIJING, now) : null;
  const destination = now
    ? clockParts(briefing.timezone || "UTC", now)
    : null;
  const isDay = destination
    ? destination.hour >= 6 && destination.hour < 18
    : true;

  return (
    <section className="noise relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141916] p-5 text-[#f2efe6] shadow-float">
      <div
        className="pointer-events-none absolute -right-20 -top-24 h-60 w-60 rounded-full opacity-30 blur-3xl"
        style={{ background: briefing.accent ?? "#8a6b4f" }}
      />
      <div className="relative flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-white/45">
          Live clock / 此刻
        </span>
        <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-1 font-mono text-[9px] tracking-[0.06em] text-white/65">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#8fb39b]" />
          实时
        </span>
      </div>

      <div className="relative mt-5 grid grid-cols-[1.15fr_1fr] gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm" aria-hidden>
              {isDay ? "☀️" : "🌙"}
            </span>
            <p className="truncate text-[11px] text-white/55">
              {briefing.capital || briefing.countryName} · 当地
            </p>
          </div>
          <p
            data-testid="clock-destination"
            className="mt-2 font-mono text-[34px] font-light leading-none tracking-[-0.05em] tabular-nums"
          >
            {destination?.time ?? "--:--:--"}
          </p>
          <p className="mt-2 text-[10px] text-white/45">
            {destination?.date ?? " "}
          </p>
        </div>
        <div className="min-w-0 border-l border-white/10 pl-3 text-right">
          <p className="text-[11px] text-white/55">北京 · UTC+8</p>
          <p
            data-testid="clock-local"
            className="mt-2 font-mono text-[22px] leading-none tracking-[-0.04em] tabular-nums text-white/75"
          >
            {local?.time ?? "--:--:--"}
          </p>
          <p className="mt-2 text-[10px] text-white/40">{local?.date ?? " "}</p>
        </div>
      </div>

      <div className="relative mt-auto flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <p
          data-testid="clock-diff"
          className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[10px] text-white/70"
        >
          {now ? diffLabel(briefing.timezone || "UTC", now) : "计算时差…"}
        </p>
        <p
          data-testid="clock-daynight"
          className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/40"
        >
          {isDay ? "☀️ 白昼" : "🌙 夜晚"} · {briefing.timezone}
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FX converter                                                        */
/* ------------------------------------------------------------------ */

function sanitizeAmount(value: string) {
  const cleaned = value.replace(/[,\s]/g, "").replace(/[^\d.]/g, "");
  const [head, ...rest] = cleaned.split(".");
  if (!rest.length) return head ?? "";
  return `${head}.${rest.join("").slice(0, 4)}`;
}

function formatAmount(value: number, digits: number) {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function FxConverter({ briefing }: { briefing: CountryBriefing }) {
  const fallbackRate = 1 / briefing.exchangeRateToCNY;
  const [fx, setFx] = React.useState<FxSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [cny, setCny] = React.useState("1000");
  const [local, setLocal] = React.useState(() =>
    (1000 * fallbackRate).toFixed(currencyDigits(briefing.currencyCode)),
  );
  const lastEdited = React.useRef<"cny" | "local">("cny");

  const fxRequestRef = React.useRef(0);

  const load = React.useCallback(async () => {
    const requestId = ++fxRequestRef.current;
    setLoading(true);
    try {
      const response = await fetch("/api/fx", { cache: "no-store" });
      if (!response.ok) throw new Error("汇率获取失败");
      const snapshot = (await response.json()) as FxSnapshot;
      if (requestId === fxRequestRef.current) setFx(snapshot);
    } catch (error) {
      if (
        requestId === fxRequestRef.current &&
        !(error instanceof DOMException && error.name === "AbortError")
      ) {
        setFx(null);
      }
    } finally {
      if (requestId === fxRequestRef.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const liveRate = fx?.rates?.[briefing.currencyCode];
  const cnyToLocal =
    typeof liveRate === "number" && liveRate > 0 ? liveRate : fallbackRate;
  const localToCny = 1 / cnyToLocal;
  const digits = currencyDigits(briefing.currencyCode);
  const symbol = currencySymbol(briefing.currencyCode);

  // Recompute the passive side whenever the rate or country changes.
  React.useEffect(() => {
    if (lastEdited.current === "cny") {
      const value = Number(cny);
      if (Number.isFinite(value) && value > 0) {
        setLocal((value * cnyToLocal).toFixed(digits));
      }
    } else {
      const value = Number(local);
      if (Number.isFinite(value) && value > 0) {
        setCny((value * localToCny).toFixed(2));
      }
    }
    // Only react to a rate/country change; user input is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnyToLocal, briefing.id]);

  function editCny(raw: string) {
    lastEdited.current = "cny";
    const next = sanitizeAmount(raw);
    setCny(next);
    const value = Number(next);
    setLocal(
      next === "" || !Number.isFinite(value)
        ? ""
        : (value * cnyToLocal).toFixed(digits),
    );
  }

  function editLocal(raw: string) {
    lastEdited.current = "local";
    const next = sanitizeAmount(raw);
    setLocal(next);
    const value = Number(next);
    setCny(
      next === "" || !Number.isFinite(value)
        ? ""
        : (value * localToCny).toFixed(2),
    );
  }

  function swap() {
    lastEdited.current = lastEdited.current === "cny" ? "local" : "cny";
    const nextCny = local;
    const nextLocal = cny;
    setCny(nextCny);
    setLocal(nextLocal);
  }

  const source = liveRate
    ? fx?.source === "live"
      ? "LIVE"
      : "SNAPSHOT"
    : "ARCHIVE";

  return (
    <section className="surface flex h-full flex-col p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="eyebrow">Exchange / 实时汇率</p>
          <h3 className="mt-2 text-sm font-medium">
            人民币 ⇄ {briefing.currencyCode}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label="刷新汇率"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </button>
      </div>

      <div className="mt-4 rounded-xl border border-border/70 bg-muted/35 p-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <label className="min-w-0">
            <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
              CNY · 人民币
            </span>
            <div className="mt-1 flex items-baseline gap-1 border-b border-border/70 pb-1">
              <span className="font-mono text-[11px] text-muted-foreground">¥</span>
              <input
                data-testid="fx-cny"
                aria-label="人民币金额"
                inputMode="decimal"
                value={cny}
                onChange={(event) => editCny(event.target.value)}
                className="min-w-0 flex-1 bg-transparent font-mono text-[17px] tabular-nums outline-none placeholder:text-muted-foreground/40"
                placeholder="0"
              />
            </div>
          </label>
          <button
            type="button"
            onClick={swap}
            className="mb-1 grid h-7 w-7 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-clay"
            aria-label="互换金额"
          >
            <ArrowLeftRight className="h-3 w-3" />
          </button>
          <label className="min-w-0 text-right">
            <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
              {briefing.currencyCode} · 当地
            </span>
            <div className="mt-1 flex items-baseline justify-end gap-1 border-b border-border/70 pb-1">
              <span className="font-mono text-[11px] text-muted-foreground">
                {symbol}
              </span>
              <input
                data-testid="fx-local"
                aria-label="当地货币金额"
                inputMode="decimal"
                value={local}
                onChange={(event) => editLocal(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-right font-mono text-[17px] tabular-nums outline-none placeholder:text-muted-foreground/40"
                placeholder="0"
              />
            </div>
          </label>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2">
          <div className="space-y-0.5 font-mono text-[9px] text-muted-foreground">
            <p data-testid="fx-rate-cny-local">
              1 CNY = {formatAmount(cnyToLocal, 4)} {briefing.currencyCode}
            </p>
            <p data-testid="fx-rate-local-cny">
              1 {briefing.currencyCode} = {formatAmount(localToCny, 4)} CNY
            </p>
          </div>
          <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-wider text-muted-foreground/70">
            <span
              className={cn(
                "h-1 w-1 rounded-full",
                source === "LIVE"
                  ? "bg-moss"
                  : source === "SNAPSHOT"
                    ? "bg-amber-500"
                    : "bg-muted-foreground/40",
              )}
            />
            {source}
          </span>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-center gap-1.5">
          <Coins className="h-3 w-3 text-muted-foreground" strokeWidth={1.6} />
          <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
            常用面额速查
          </p>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {[100, 500, 1000].map((amount) => (
            <div
              key={amount}
              data-testid={`fx-quick-${amount}`}
              className="rounded-lg border border-border/60 bg-background/60 px-2 py-1.5 text-center"
            >
              <p className="font-mono text-[10px] tabular-nums text-foreground/75">
                {symbol}
                {formatAmount(amount, 0)}
              </p>
              <p className="mt-0.5 font-mono text-[9px] tabular-nums text-muted-foreground">
                ≈ ¥{formatAmount(amount * localToCny, 2)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-auto pt-3 text-[9px] leading-relaxed text-muted-foreground/80">
        中间价参考 · 银行与信用卡实际结算价可能含 1–3% 手续费。汇率由 AI 与
        /api/fx 共同提供，出发前请再核对一次。
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Practical info                                                      */
/* ------------------------------------------------------------------ */

const PRACTICAL_ROWS = [
  { key: "visaPolicy", label: "签证政策", icon: Stamp },
  { key: "powerPlug", label: "插座电压", icon: PlugZap },
  { key: "tippingHabit", label: "小费习惯", icon: HandCoins },
  { key: "emergencyNumber", label: "紧急电话", icon: PhoneCall },
] as const;

export function PracticalCard({ briefing }: { briefing: CountryBriefing }) {
  return (
    <section className="surface flex h-full flex-col p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="eyebrow">Pre-flight / 行前速查</p>
          <h3 className="mt-2 text-sm font-medium">落地之前，先记住这四件事</h3>
        </div>
        <ShieldCheck className="h-4 w-4 text-moss" strokeWidth={1.6} />
      </div>

      <div className="mt-4 space-y-3">
        {PRACTICAL_ROWS.map((row) => {
          const Icon = row.icon;
          return (
            <div key={row.key} className="flex items-start gap-2.5">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <Icon className="h-3 w-3" strokeWidth={1.6} />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-muted-foreground">
                  {row.label}
                </p>
                <p
                  data-testid={`practical-${row.key}`}
                  className="mt-0.5 text-[11px] leading-snug text-foreground/80"
                >
                  {briefing.practicalInfo[row.key]}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-auto flex items-center gap-1.5 pt-3 text-[9px] text-muted-foreground">
        <span className="h-1 w-1 rounded-full bg-clay" />
        对中国公民 · 仅作行前参考，以官方最新公告为准
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Taboos & foods                                                      */
/* ------------------------------------------------------------------ */

export function TabooCard({ briefing }: { briefing: CountryBriefing }) {
  return (
    <section
      data-testid="taboo-list"
      className="h-full rounded-2xl border border-clay/20 bg-gradient-to-br from-clay/[0.05] to-transparent p-5"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
          <div>
            <p className="eyebrow text-clay/80">Customs / 风俗与禁忌</p>
            <h3 className="mt-1 text-sm font-medium">别用善意冒犯当地人</h3>
          </div>
        </div>
        <span className="font-mono text-[9px] text-muted-foreground">
          {briefing.customsAndTaboos.length} 条
        </span>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {briefing.customsAndTaboos.map((taboo, index) => (
          <li
            key={`${taboo.slice(0, 12)}-${index}`}
            className="flex items-start gap-2 rounded-xl border border-clay/15 bg-card/70 px-2.5 py-2"
          >
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-clay/10 font-mono text-[8px] text-clay">
              {index + 1}
            </span>
            <p className="text-[11px] leading-relaxed text-foreground/80">
              {taboo}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FoodsCard({
  briefing,
  onRefresh,
  refreshing = false,
}: {
  briefing: CountryBriefing;
  /** One-click retry when the gallery still contains safe placeholders. */
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const showRefresh =
    Boolean(onRefresh) && needsFoodsRefresh(briefing.signatureFoods);
  return (
    <section className="surface h-full p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
          <div>
            <p className="eyebrow">Table / 美食图鉴</p>
            <h3 className="mt-1 text-sm font-medium">
              先吃哪一口，才算真的到过
            </h3>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-[9px] text-muted-foreground">
            {briefing.signatureFoods.length} 道
          </span>
          {showRefresh ? (
            <button
              type="button"
              data-testid="foods-refresh"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-full border border-clay/30 bg-clay/[0.06] px-2 py-1 text-[9px] text-clay transition-colors hover:bg-clay/15 disabled:opacity-60"
            >
              <RefreshCw
                className={cn("h-2.5 w-2.5", refreshing && "animate-spin")}
              />
              {refreshing ? "重试中…" : "重新生成美食"}
            </button>
          ) : null}
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {briefing.signatureFoods.map((food) => (
          <div
            key={food.name}
            className="group rounded-xl border border-border/70 bg-background/50 p-3 transition-colors hover:border-clay/30"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-clay" />
              <p className="text-[11.5px] font-medium">{food.name}</p>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
              {food.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
