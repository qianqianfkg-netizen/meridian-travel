"use client";

import * as React from "react";
import {
  CalendarDays,
  Clock3,
  Compass,
  Landmark,
  MapPin,
  ShieldAlert,
  Sparkles,
  Star,
  Sunrise,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  X,
} from "lucide-react";
import type {
  AttractionAtom,
  DestinationAtom,
  RestaurantAtom,
} from "@/types/atom";
import {
  formatHours,
  splitSentiments,
} from "@/lib/atoms/atom-utils";
import { AtomCover } from "@/components/studio/atom-cover";
import { cn } from "@/lib/utils";
import type { DayOption } from "@/components/studio/atom-card";

function Section({
  icon: Icon,
  label,
  testId,
  children,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  testId?: string;
  children: React.ReactNode;
  tone?: "default" | "warn" | "accent";
}) {
  return (
    <section
      data-testid={testId}
      className={cn(
        "rounded-xl border p-3",
        tone === "warn"
          ? "border-clay/20 bg-clay/[0.035]"
          : tone === "accent"
            ? "border-amber-500/20 bg-amber-500/[0.035]"
            : "border-border/70 bg-card/50",
      )}
    >
      <div className="flex items-center gap-1.5">
        <Icon
          className={cn(
            "h-3 w-3",
            tone === "warn"
              ? "text-clay"
              : tone === "accent"
                ? "text-amber-600"
                : "text-moss",
          )}
        />
        <h3 className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </h3>
      </div>
      <div className="mt-1.5 text-[10.5px] leading-relaxed text-foreground/80">
        {children}
      </div>
    </section>
  );
}

function AttractionDetail({ atom }: { atom: AttractionAtom }) {
  return (
    <div className="space-y-2.5">
      <Section
        icon={Sunrise}
        label="Best time · 最佳时段"
        testId="atom-detail-best-time"
        tone="accent"
      >
        {atom.bestTimeToVisit}
      </Section>
      <Section icon={Ticket} label="Ticket · 门票与预约" testId="atom-detail-tickets">
        <p>{atom.ticketInfo}</p>
        <p className="mt-2 flex items-start gap-1.5 border-t border-border/60 pt-2 text-foreground/70">
          <Clock3 className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
          {atom.openingHours}
        </p>
      </Section>
      <Section
        icon={Compass}
        label="Route · 游玩动线"
        testId="atom-detail-route"
      >
        {atom.routeSuggestion}
      </Section>
      <Section
        icon={Landmark}
        label="History · 深度历史与人文背景"
        testId="atom-detail-history"
      >
        <p className="whitespace-pre-line">{atom.historicalBackground}</p>
      </Section>
      <Section
        icon={ShieldAlert}
        label="Precautions · 避坑与注意事项"
        testId="atom-detail-precautions"
        tone="warn"
      >
        {atom.precautions}
      </Section>
      {atom.highlights.length ? (
        <div className="flex flex-wrap gap-1">
          {atom.highlights.map((highlight) => (
            <span
              key={highlight}
              className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[8px] text-muted-foreground"
            >
              <Sparkles className="mr-0.5 inline h-2 w-2 text-clay" />
              {highlight}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RestaurantDetail({ atom }: { atom: RestaurantAtom }) {
  const { positive, negative } = splitSentiments(atom.sentimentTags);
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border/70 bg-card/50 p-2.5 text-center">
          <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground">
            Google
          </p>
          <p className="mt-1 flex items-center justify-center gap-0.5 font-mono text-[15px] text-amber-700 dark:text-amber-400">
            <Star className="h-3 w-3 fill-current" />
            {atom.googleRating.toFixed(1)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/50 p-2.5 text-center">
          <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground">
            Overall
          </p>
          <p className="mt-1 font-mono text-[15px] text-moss">
            {Math.round(atom.overallScore)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/50 p-2.5 text-center">
          <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground">
            Price
          </p>
          <p className="mt-1 font-mono text-[15px]">
            {atom.priceLevel ?? "—"}
          </p>
        </div>
      </div>

      <Section icon={Sparkles} label="Verdict · 综合口碑" testId="atom-detail-verdict">
        {atom.summaryEvaluation}
      </Section>

      <div className="rounded-xl border border-border/70 bg-card/50 p-3">
        <div className="flex items-center gap-1.5">
          <ThumbsUp className="h-3 w-3 text-moss" />
          <h3 className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
            Sentiment · 正负向统计
          </h3>
        </div>
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1">
            {positive.map((tag) => (
              <span
                key={`detail-p-${tag.tag}`}
                data-testid="atom-detail-sentiment-positive"
                className="inline-flex items-center gap-1 rounded bg-moss/[0.12] px-2 py-1 text-[9px] font-medium text-moss"
              >
                <ThumbsUp className="h-2.5 w-2.5" />
                {tag.tag}
                <span className="font-mono text-[8px] opacity-80">
                  {tag.countText}
                </span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {negative.map((tag) => (
              <span
                key={`detail-n-${tag.tag}`}
                data-testid="atom-detail-sentiment-negative"
                className="inline-flex items-center gap-1 rounded bg-clay/[0.12] px-2 py-1 text-[9px] font-medium text-clay"
              >
                <ThumbsDown className="h-2.5 w-2.5" />
                {tag.tag}
                <span className="font-mono text-[8px] opacity-80">
                  {tag.countText}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <Section icon={Ticket} label="Details · 到店信息" testId="atom-detail-tickets">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="font-mono text-[7px] uppercase tracking-wider text-muted-foreground/60">
              Cuisine
            </p>
            <p className="mt-0.5">{atom.cuisine ?? atom.categoryLabel}</p>
          </div>
          <div>
            <p className="font-mono text-[7px] uppercase tracking-wider text-muted-foreground/60">
              Signature
            </p>
            <p className="mt-0.5">{atom.signatureDish ?? "以菜单为准"}</p>
          </div>
          <div className="col-span-2">
            <p className="font-mono text-[7px] uppercase tracking-wider text-muted-foreground/60">
              Opening hours
            </p>
            <p className="mt-0.5">{atom.openingHours ?? "以现场公示为准"}</p>
          </div>
        </div>
      </Section>

      <Section
        icon={ShieldAlert}
        label="Queue · 排队与到店提示"
        testId="atom-detail-precautions"
        tone="warn"
      >
        {atom.openingHours
          ? `营业时间：${atom.openingHours}。热门时段建议提前 15–30 分钟到店或先电话确认；排队较久时，可把用餐安排在景点动线的最后一段。`
          : "热门时段建议提前 15–30 分钟到店或先电话确认；排队较久时，可把用餐安排在景点动线的最后一段。"}
      </Section>
    </div>
  );
}

export function AtomDetailDrawer({
  atom,
  days,
  wishlisted,
  onClose,
  onToggleWishlist,
  onImport,
}: {
  atom: DestinationAtom | null;
  days: DayOption[];
  wishlisted: boolean;
  onClose: () => void;
  onToggleWishlist: (atom: DestinationAtom) => void;
  onImport: (atom: DestinationAtom, dayIndex: number) => void;
}) {
  React.useEffect(() => {
    if (!atom) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [atom, onClose]);

  if (!atom) return null;

  return (
    <div className="fixed inset-0 z-40" data-testid="atom-detail-drawer">
      <button
        type="button"
        aria-label="关闭景点档案"
        onClick={onClose}
        className="absolute inset-0 bg-black/25 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${atom.name} 深度档案`}
        data-atom-id={atom.id}
        className="absolute bottom-0 right-0 top-16 flex w-full max-w-[430px] flex-col border-l border-border bg-background shadow-float"
      >
        <div className="relative h-36 shrink-0 overflow-hidden">
          <AtomCover atom={atom} className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-white/55">
              {atom.kind === "attraction" ? "Attraction dossier" : "Table dossier"}
            </p>
            <h2 className="mt-1 text-[19px] font-semibold leading-tight">
              {atom.name}
            </h2>
            <p className="mt-1 flex items-center gap-2 text-[9px] text-white/65">
              <MapPin className="h-2.5 w-2.5" />
              {atom.city} · {atom.country}
              <span className="font-mono text-[8px] text-white/40">
                {atom.lat.toFixed(4)}, {atom.lng.toFixed(4)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full border border-white/20 bg-black/35 text-white/80 backdrop-blur transition-colors hover:bg-black/55 hover:text-white"
            aria-label="关闭"
            data-testid="atom-detail-close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/35 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-white/75 backdrop-blur">
            {atom.categoryLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-2 py-0.5 font-mono text-[8px]">
              <Clock3 className="h-2.5 w-2.5" />
              {formatHours(atom.durationHours)}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[8px] text-muted-foreground">
              {atom.source === "ai"
                ? "AI"
                : atom.source === "archive"
                  ? "离线档案"
                  : atom.source === "paste"
                    ? "攻略拆解"
                    : "手动"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleWishlist(atom)}
            data-testid="atom-detail-wishlist"
            data-wishlisted={wishlisted ? "true" : "false"}
            className={cn(
              "flex h-7 items-center gap-1 rounded-md border px-2 text-[9px] transition-colors",
              wishlisted
                ? "border-clay/30 bg-clay/10 text-clay"
                : "border-border text-muted-foreground hover:text-clay",
            )}
          >
            <Star
              className={cn("h-3 w-3", wishlisted && "fill-clay")}
              strokeWidth={1.8}
            />
            {wishlisted ? "已收藏" : "加入心愿单"}
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <p className="rounded-xl border border-clay/15 bg-clay/[0.04] p-3 text-[11px] leading-relaxed text-foreground/85">
            {atom.summary}
          </p>
          <div className="mt-2.5">
            {atom.kind === "attraction" ? (
              <AttractionDetail atom={atom} />
            ) : (
              <RestaurantDetail atom={atom} />
            )}
          </div>
          <p className="mt-3 font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground/45">
            {atom.kind === "attraction" ? "AttractionAtomSchema" : "RestaurantAtomSchema"} ·{" "}
            {atom.id.slice(0, 42)}
          </p>
        </div>

        <div className="shrink-0 border-t border-border/70 p-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-3 w-3 shrink-0 text-muted-foreground" />
            <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground">
              加入日程
            </span>
            <div className="thin-scroll ml-auto flex max-w-[280px] gap-1 overflow-x-auto">
              {days.map((day) => (
                <button
                  key={day.index}
                  type="button"
                  data-testid={`atom-detail-import-day-${day.index}`}
                  onClick={() => onImport(atom, day.index)}
                  className="shrink-0 rounded border border-clay/25 bg-clay/[0.06] px-1.5 py-1 font-mono text-[8px] text-clay transition-colors hover:bg-clay/15"
                >
                  D{day.index + 1}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
