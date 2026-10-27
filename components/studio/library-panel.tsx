"use client";

import * as React from "react";
import {
  ArrowDownToLine,
  Backpack,
  Building2,
  Coffee,
  Compass,
  GripVertical,
  Hotel,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trees,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import type { GeoCategory, GeoEntity } from "@/types/schema";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { AiAtomsDialog } from "@/components/studio/ai-atoms-dialog";

export const categoryMeta: Record<
  GeoCategory,
  { label: string; icon: LucideIcon; color: string; bg: string }
> = {
  attraction: {
    label: "景点",
    icon: MapPin,
    color: "text-clay",
    bg: "bg-clay/10",
  },
  restaurant: {
    label: "餐厅",
    icon: UtensilsCrossed,
    color: "text-amber-700 dark:text-amber-500",
    bg: "bg-amber-500/10",
  },
  cafe: {
    label: "咖啡",
    icon: Coffee,
    color: "text-amber-700 dark:text-amber-500",
    bg: "bg-amber-500/10",
  },
  hotel: {
    label: "住宿",
    icon: Hotel,
    color: "text-sky",
    bg: "bg-sky/10",
  },
  nature: {
    label: "自然",
    icon: Trees,
    color: "text-moss",
    bg: "bg-moss/10",
  },
  shopping: {
    label: "购物",
    icon: ShoppingBag,
    color: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-500/10",
  },
  transit: {
    label: "交通",
    icon: Compass,
    color: "text-muted-foreground",
    bg: "bg-muted",
  },
  wishlist: {
    label: "心愿",
    icon: Sparkles,
    color: "text-clay",
    bg: "bg-clay/10",
  },
};

type Filter = "all" | "sight" | "food" | "stay" | "wish";

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "sight", label: "景点" },
  { id: "food", label: "餐食" },
  { id: "stay", label: "住宿" },
  { id: "wish", label: "心愿" },
];

function accepts(entity: GeoEntity, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "sight") {
    return ["attraction", "nature", "shopping"].includes(entity.category);
  }
  if (filter === "food") {
    return ["restaurant", "cafe"].includes(entity.category);
  }
  if (filter === "stay") return entity.category === "hotel";
  return entity.category === "wishlist";
}

function EntityCard({ entity }: { entity: GeoEntity }) {
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const activeEntityId = useStudioStore((state) => state.activeEntityId);
  const selectEntity = useStudioStore((state) => state.selectEntity);
  const addEntity = useStudioStore((state) => state.addEntity);
  const trip = useStudioStore((state) => state.trip);
  const used = trip.items.some((item) => item.entityId === entity.id);
  const meta = categoryMeta[entity.category];
  const Icon = meta.icon;
  const active = activeEntityId === entity.id;
  const dayLabel = trip.days[selectedDay]?.date.slice(5).replace("-", ".");

  return (
    <div
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("application/x-meridian-entity", entity.id);
        event.dataTransfer.effectAllowed = "copy";
      }}
      onClick={() => selectEntity(active ? null : entity.id)}
      className={cn(
        "group relative flex cursor-grab items-center gap-2.5 rounded-xl border p-2 transition-all duration-200 active:cursor-grabbing",
        active
          ? "border-clay/30 bg-clay/[0.045]"
          : "border-transparent hover:border-border hover:bg-card",
      )}
    >
      <SafeImage
        src={entity.image}
        fallback="/art/kyoto-alt.svg"
        alt={entity.name}
        width={160}
        loading="eager"
        containerClassName={cn(
          "h-11 w-11 shrink-0 rounded-lg",
          entity.category === "hotel" && "rounded-xl",
        )}
        className="transition-transform duration-500 group-hover:scale-105"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[12px] font-medium leading-tight">
            {entity.name}
          </p>
          {used ? (
            <span className="h-1 w-1 shrink-0 rounded-full bg-moss" title="已在行程中" />
          ) : null}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[9px] text-muted-foreground">
          <Icon className={cn("h-2.5 w-2.5", meta.color)} strokeWidth={1.8} />
          <span>{meta.label}</span>
          {entity.rating ? (
            <>
              <span className="text-border">/</span>
              <Star className="h-2.5 w-2.5 fill-amber-500/70 text-amber-500/70" />
              <span className="font-mono">{entity.rating.toFixed(1)}</span>
            </>
          ) : null}
          {entity.durationMin && entity.durationMin > 0 ? (
            <>
              <span className="text-border">/</span>
              <span className="font-mono">{entity.durationMin}m</span>
            </>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          addEntity(entity.id);
        }}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground opacity-100 shadow-sm transition-all hover:border-clay/30 hover:text-clay sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
        title={`加入 D${selectedDay + 1} · ${dayLabel}`}
        aria-label={`将 ${entity.name} 加入第 ${selectedDay + 1} 天`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      <GripVertical className="h-3 w-3 shrink-0 text-muted-foreground/20 group-hover:hidden" />
    </div>
  );
}

export function LibraryPanel() {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const [filter, setFilter] = React.useState<Filter>("all");
  const [query, setQuery] = React.useState("");
  const [aiOpen, setAiOpen] = React.useState(false);

  const entities = trip.entities
    .filter((entity) => accepts(entity, filter))
    .filter((entity) => {
      if (!query.trim()) return true;
      const needle = query.trim().toLowerCase();
      return (
        entity.name.toLowerCase().includes(needle) ||
        entity.nameEn?.toLowerCase().includes(needle) ||
        entity.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });

  const usedCount = new Set(
    trip.items.map((item) => item.entityId).filter(Boolean),
  ).size;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden border-border/70 bg-background/50 lg:border-r">
      <div className="border-b border-border/70 px-4 py-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <Backpack className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
              <span className="eyebrow">Atom Library</span>
            </div>
            <h2 className="mt-1.5 text-[15px] font-medium">原子素材库</h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="flex h-6 items-center gap-1 rounded-md border border-clay/25 bg-clay/[0.05] px-1.5 font-mono text-[8px] text-clay transition-colors hover:bg-clay/10"
              title="AI 生成景点 / 餐厅素材"
            >
              <Sparkles className="h-2.5 w-2.5" />
              AI 生成
            </button>
            <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
              {usedCount}/{trip.entities.length}
            </span>
          </div>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索景点、餐厅、标签…"
            className="h-8 w-full rounded-lg border border-input bg-card/60 pl-8 pr-2 text-[11px] outline-none placeholder:text-muted-foreground/60 focus:border-foreground/25"
          />
        </div>
        <div className="thin-scroll mt-2 flex gap-1 overflow-x-auto pb-0.5">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "shrink-0 rounded-md px-2 py-1 text-[10px] transition-colors",
                filter === item.id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {entities.length ? (
          <div className="space-y-0.5">
            {entities.map((entity) => (
              <EntityCard key={entity.id} entity={entity} />
            ))}
          </div>
        ) : (
          <div className="grid place-items-center px-4 py-16 text-center">
            <Building2 className="h-6 w-6 text-muted-foreground/30" />
            <p className="mt-3 text-[11px] text-muted-foreground">
              没有匹配的素材
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground/60">
              换一个关键词，或切换到「全部」
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-border/70 p-3">
        <div className="mb-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-clay/20 bg-clay/[0.04] text-[10px] text-clay transition-colors hover:bg-clay/[0.08]"
          >
            <Sparkles className="h-3 w-3" />
            AI 素材猎手 · 任意城市 / 攻略
          </button>
        </div>
        <div className="rounded-xl border border-dashed border-border bg-card/40 p-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-muted-foreground">
              Drop zone
            </p>
            <Badge variant="outline" className="h-4 px-1.5 font-mono text-[8px]">
              D{selectedDay + 1}
            </Badge>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[10px] leading-relaxed text-muted-foreground">
            <ArrowDownToLine className="h-3 w-3 shrink-0" />
            拖拽素材到中间时间轴，或点卡片右侧 + 号
          </p>
        </div>
      </div>
      <AiAtomsDialog open={aiOpen} onOpenChange={setAiOpen} />
    </section>
  );
}
