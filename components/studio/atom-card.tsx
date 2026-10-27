"use client";

import * as React from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Plus,
  Star,
  Sunrise,
  ThumbsDown,
  ThumbsUp,
  UtensilsCrossed,
} from "lucide-react";
import type {
  AttractionAtom,
  DestinationAtom,
  RestaurantAtom,
} from "@/types/atom";
import {
  formatHours,
  shortBestTime,
  splitSentiments,
} from "@/lib/atoms/atom-utils";
import { AtomCover } from "@/components/studio/atom-cover";
import { cn } from "@/lib/utils";

export type DayOption = { index: number; date: string };

export type AtomCardActions = {
  wishlisted: boolean;
  selected: boolean;
  onOpen: (atom: DestinationAtom) => void;
  onToggleWishlist: (atom: DestinationAtom) => void;
  onToggleSelect: (atom: DestinationAtom) => void;
  onImport: (atom: DestinationAtom, dayIndex: number) => void;
};

function dayLabel(day: DayOption) {
  return `Day ${day.index + 1} · ${day.date.slice(5).replace("-", ".")}`;
}

function StarButton({
  active,
  onClick,
}: {
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid="atom-wishlist-toggle"
      data-wishlisted={active ? "true" : "false"}
      aria-label={active ? "移出心愿单" : "加入心愿单"}
      aria-pressed={active}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors",
        active
          ? "border-clay/30 bg-clay/10 text-clay"
          : "border-transparent text-muted-foreground/45 hover:border-border hover:bg-accent hover:text-clay",
      )}
    >
      <Star
        className={cn("h-3.5 w-3.5", active && "fill-clay text-clay")}
        strokeWidth={1.8}
      />
    </button>
  );
}

function SelectButton({
  active,
  onClick,
}: {
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid="atom-select-toggle"
      aria-label={active ? "取消选择" : "选择用于批量导入"}
      aria-pressed={active}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "grid h-5 w-5 shrink-0 place-items-center rounded border transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-card text-transparent hover:border-foreground/40",
      )}
    >
      <Check className="h-3 w-3" strokeWidth={3} />
    </button>
  );
}

function ImportMenu({
  atom,
  days,
  open,
  onToggle,
  onImport,
}: {
  atom: DestinationAtom;
  days: DayOption[];
  open: boolean;
  onToggle: (atom: DestinationAtom) => void;
  onImport: (atom: DestinationAtom, dayIndex: number) => void;
}) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        data-testid="atom-import-toggle"
        onClick={(event) => {
          event.stopPropagation();
          onToggle(atom);
        }}
        className="flex h-6 items-center gap-1 rounded-md border border-border bg-card px-1.5 font-mono text-[8px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
        title="加入日程"
      >
        <Plus className="h-2.5 w-2.5" />
        日程
      </button>
      {open ? (
        <div
          className="flex max-w-full flex-wrap justify-end gap-1"
          data-testid="atom-import-menu"
        >
          {days.map((day) => (
            <button
              key={day.index}
              type="button"
              data-testid={`atom-import-day-${day.index}`}
              onClick={(event) => {
                event.stopPropagation();
                onImport(atom, day.index);
              }}
              className="rounded border border-clay/25 bg-clay/[0.06] px-1.5 py-0.5 font-mono text-[8px] text-clay transition-colors hover:bg-clay/15"
            >
              {dayLabel(day)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CityPill({ atom }: { atom: DestinationAtom }) {
  return (
    <span className="inline-flex max-w-[110px] items-center gap-0.5 truncate rounded-full bg-clay/[0.08] px-1.5 py-0.5 text-[8px] text-clay">
      <MapPin className="h-2 w-2 shrink-0" />
      <span className="truncate">{atom.city}</span>
    </span>
  );
}

function AttractionBody({ atom }: { atom: AttractionAtom }) {
  return (
    <>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <CityPill atom={atom} />
        <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[8px] text-foreground/70">
          <Clock3 className="h-2 w-2" />
          {formatHours(atom.durationHours)}
        </span>
        {atom.rating ? (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/10 px-1.5 py-0.5 font-mono text-[8px] text-amber-700 dark:text-amber-400">
            <Star className="h-2 w-2 fill-current" />
            {atom.rating.toFixed(1)}
          </span>
        ) : null}
      </div>
      <p
        className="mt-1.5 flex items-start gap-1 truncate text-[9px] leading-snug text-foreground/65"
        title={atom.bestTimeToVisit}
      >
        <Sunrise className="mt-0.5 h-2.5 w-2.5 shrink-0 text-amber-600/80" />
        <span className="truncate">{shortBestTime(atom.bestTimeToVisit, 34)}</span>
      </p>
      <p className="mt-1 line-clamp-2 text-[9.5px] leading-relaxed text-muted-foreground">
        {atom.summary}
      </p>
    </>
  );
}

function RestaurantBody({ atom }: { atom: RestaurantAtom }) {
  const { positive, negative } = splitSentiments(atom.sentimentTags);
  return (
    <>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/10 px-1.5 py-0.5 font-mono text-[8px] text-amber-700 dark:text-amber-400">
          <Star className="h-2 w-2 fill-current" />
          {atom.googleRating.toFixed(1)}
          <span className="text-[7px] text-muted-foreground">Google</span>
        </span>
        <span className="inline-flex max-w-[128px] items-center gap-0.5 truncate rounded-full bg-moss/[0.08] px-1.5 py-0.5 text-[8px] text-moss">
          <UtensilsCrossed className="h-2 w-2 shrink-0" />
          <span className="truncate">{atom.categoryLabel}</span>
        </span>
        <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[8px] text-muted-foreground">
          综合 {Math.round(atom.overallScore)}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {positive.slice(0, 3).map((tag) => (
          <span
            key={`p-${tag.tag}`}
            data-testid="atom-sentiment-positive"
            data-sentiment="positive"
            className="inline-flex items-center gap-0.5 rounded bg-moss/[0.12] px-1.5 py-0.5 text-[8px] font-medium text-moss"
          >
            <ThumbsUp className="h-2 w-2" />
            {tag.tag}
            <span className="font-mono text-[7px] opacity-80">{tag.countText}</span>
          </span>
        ))}
        {negative.slice(0, 3).map((tag) => (
          <span
            key={`n-${tag.tag}`}
            data-testid="atom-sentiment-negative"
            data-sentiment="negative"
            className="inline-flex items-center gap-0.5 rounded bg-clay/[0.12] px-1.5 py-0.5 text-[8px] font-medium text-clay"
          >
            <ThumbsDown className="h-2 w-2" />
            {tag.tag}
            <span className="font-mono text-[7px] opacity-80">{tag.countText}</span>
          </span>
        ))}
      </div>
      <p className="mt-1 line-clamp-2 text-[9.5px] leading-relaxed text-muted-foreground">
        {atom.summaryEvaluation}
      </p>
    </>
  );
}

export function AtomCard({
  atom,
  days,
  actions,
}: {
  atom: DestinationAtom;
  days: DayOption[];
  actions: AtomCardActions;
}) {
  const [importOpen, setImportOpen] = React.useState(false);

  return (
    <div
      data-testid="atom-card"
      data-atom-id={atom.id}
      data-atom-kind={atom.kind}
      data-atom-name={atom.name}
      role="button"
      tabIndex={0}
      onClick={() => actions.onOpen(atom)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          actions.onOpen(atom);
        }
      }}
      className={cn(
        "group relative cursor-pointer rounded-xl border bg-card/60 p-2 transition-all duration-200",
        actions.selected
          ? "border-foreground/25 bg-foreground/[0.03] shadow-sm"
          : "border-border/60 hover:border-clay/30 hover:bg-card",
      )}
    >
      <div className="flex gap-2.5">
        <div className="relative shrink-0">
          <AtomCover
            atom={atom}
            compact
            className="h-[72px] w-[72px] rounded-lg border border-border/50"
          />
          <div className="absolute -left-1 -top-1">
            <SelectButton
              active={actions.selected}
              onClick={() => actions.onToggleSelect(atom)}
            />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium leading-tight">
                {atom.name}
              </p>
              {atom.nameEn ? (
                <p className="mt-0.5 truncate font-mono text-[7px] uppercase tracking-[0.08em] text-muted-foreground/55">
                  {atom.nameEn}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <StarButton
                active={actions.wishlisted}
                onClick={() => actions.onToggleWishlist(atom)}
              />
            </div>
          </div>

          {atom.kind === "attraction" ? (
            <AttractionBody atom={atom} />
          ) : (
            <RestaurantBody atom={atom} />
          )}
        </div>
      </div>

      <div className="mt-1.5 flex items-center justify-between border-t border-border/50 pt-1.5">
        <div className="flex items-center gap-1">
          <CalendarDays className="h-2.5 w-2.5 text-muted-foreground/50" />
          <span className="font-mono text-[7px] uppercase tracking-[0.1em] text-muted-foreground/60">
            {atom.kind === "attraction" ? "sight atom" : "table atom"} ·{" "}
            {atom.source === "archive" ? "offline" : atom.source}
          </span>
        </div>
        <ImportMenu
          atom={atom}
          days={days}
          open={importOpen}
          onToggle={() => setImportOpen((current) => !current)}
          onImport={(target, dayIndex) => {
            setImportOpen(false);
            actions.onImport(target, dayIndex);
          }}
        />
      </div>
    </div>
  );
}
