"use client";

import * as React from "react";
import {
  BedDouble,
  CalendarClock,
  Check,
  ChevronDown,
  Loader2,
  MapPin,
  Moon,
  Pencil,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useStudioStore } from "@/store/studio-store";
import { previousHotelForDay, tonightHotelForDay } from "@/lib/routing";
import { findHotelByName } from "@/lib/hotels";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/schema";

type HotelHit = {
  id: string;
  name: string;
  nameEn?: string;
  address: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  source: "library" | "nominatim";
  stars?: number;
};

function useHotelSearch(query: string, enabled: boolean, trip: Trip) {
  const [results, setResults] = React.useState<HotelHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const near = React.useMemo(() => {
    const entity = trip.entities.find((entry) => entry.coordinates);
    return entity?.coordinates;
  }, [trip.entities]);

  React.useEffect(() => {
    const needle = query.trim();
    if (!enabled || needle.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: needle });
      if (near) {
        params.set("lat", String(near.lat));
        params.set("lng", String(near.lng));
      }
      fetch(`/api/geocode/search?${params.toString()}`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("search failed");
          return (await response.json()) as { results?: HotelHit[] };
        })
        .then((data) => {
          setResults(data.results ?? []);
          setError(null);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setError("地址补全暂不可用，可直接保存名称");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, enabled, near]);

  return { results, loading, error };
}

function HotelEditor({
  dayIndex,
  trip,
  initialName,
  onDone,
  onCancel,
}: {
  dayIndex: number;
  trip: Trip;
  initialName: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const setHotelForDay = useStudioStore((state) => state.setHotelForDay);
  const [name, setName] = React.useState(initialName);
  const [open, setOpen] = React.useState(true);
  const { results, loading, error } = useHotelSearch(name, open, trip);
  const fallback = findHotelByName(name);

  function apply(hit: HotelHit) {
    const id = setHotelForDay(dayIndex, {
      name: hit.name,
      nameEn: hit.nameEn,
      address: hit.address,
      lat: hit.lat,
      lng: hit.lng,
      city: hit.city,
      country: hit.country,
      source: hit.source,
    });
    if (id) {
      toast.success("今夜酒店已设置", {
        description: `${hit.name} · ${hit.address.slice(0, 42)}`,
      });
      setOpen(false);
      onDone();
    }
  }

  function applyManual() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.message("先输入酒店名称");
      return;
    }
    const library = fallback;
    const id = setHotelForDay(dayIndex, {
      name: trimmed,
      nameEn: library?.nameEn,
      address: library?.address,
      lat: library?.lat,
      lng: library?.lng,
      city: library?.city,
      country: library?.country,
      source: library ? "library" : "manual",
    });
    if (id) {
      toast.success("今夜酒店已记录", {
        description: library
          ? `已从内置坐标库补全地址与经纬度`
          : "未匹配到坐标，可稍后再次编辑补全",
      });
      setOpen(false);
      onDone();
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-clay/25 bg-card/80 p-2" data-testid={`hotel-editor-${dayIndex}`}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground/60" />
        <input
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (results[0]) apply(results[0]);
              else applyManual();
            }
            if (event.key === "Escape") onCancel();
          }}
          placeholder="输入酒店名称，如 暹粒柏悦酒店"
          data-testid={`hotel-input-${dayIndex}`}
          className="h-7 w-full rounded-md border border-input bg-background pl-7 pr-6 text-[10px] outline-none focus:border-clay/50"
        />
        {loading ? (
          <Loader2 className="absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 animate-spin text-clay" />
        ) : name ? (
          <button
            type="button"
            onClick={() => setName("")}
            className="absolute right-1.5 top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground"
            aria-label="清空"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        ) : null}
      </div>

      {open && results.length ? (
        <ul className="thin-scroll mt-1.5 max-h-[168px] space-y-1 overflow-y-auto" data-testid={`hotel-results-${dayIndex}`}>
          {results.map((hit, index) => (
            <li key={hit.id}>
              <button
                type="button"
                onClick={() => apply(hit)}
                data-testid={`hotel-suggestion-${dayIndex}-${index}`}
                data-hotel-name={hit.name}
                data-hotel-lat={hit.lat}
                data-hotel-lng={hit.lng}
                className="flex w-full items-start gap-1.5 rounded-md border border-transparent px-1.5 py-1 text-left transition-colors hover:border-border hover:bg-accent/60"
              >
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded bg-sky/10 text-sky">
                  <BedDouble className="h-2.5 w-2.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span className="truncate text-[10px] font-medium">{hit.name}</span>
                    {hit.stars ? (
                      <span className="shrink-0 font-mono text-[7px] text-amber-600">
                        {"★".repeat(Math.min(5, hit.stars))}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block truncate text-[8.5px] text-muted-foreground">
                    {hit.address}
                  </span>
                </span>
                <span className="shrink-0 rounded bg-muted px-1 py-0.5 font-mono text-[7px] uppercase text-muted-foreground">
                  {hit.source === "library" ? "坐标库" : "Nominatim"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {open && name.trim().length >= 2 && !results.length && !loading ? (
        <button
          type="button"
          onClick={applyManual}
          className="mt-1.5 flex w-full items-center gap-1.5 rounded-md border border-dashed border-border px-2 py-1 text-left text-[9px] text-muted-foreground hover:border-clay/40 hover:text-clay"
          data-testid={`hotel-manual-${dayIndex}`}
        >
          <Sparkles className="h-2.5 w-2.5" />
          直接使用「{name.trim()}」{fallback ? "（已匹配内置坐标）" : "（仅名称）"}
        </button>
      ) : null}
      {error ? (
        <p className="mt-1 font-mono text-[8px] text-amber-600">{error}</p>
      ) : null}
      <div className="mt-1.5 flex items-center justify-between">
        <span className="font-mono text-[7.5px] uppercase tracking-wider text-muted-foreground/55">
          地图坐标自动补全
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="font-mono text-[8px] text-muted-foreground hover:text-foreground"
        >
          取消
        </button>
      </div>
    </div>
  );
}

function AddressLine({
  address,
  lat,
  lng,
}: {
  address?: string;
  lat?: number;
  lng?: number;
}) {
  return (
    <span className="mt-0.5 flex items-start gap-1 text-[8.5px] leading-relaxed text-muted-foreground">
      <MapPin className="mt-0.5 h-2.5 w-2.5 shrink-0" />
      <span className="line-clamp-2">
        {address || "地址待补全"}
        {Number.isFinite(lat) && Number.isFinite(lng) ? (
          <span className="ml-1 font-mono text-[7.5px] text-muted-foreground/50">
            {lat!.toFixed(4)}, {lng!.toFixed(4)}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export function HotelSlot({
  dayIndex,
  variant,
}: {
  dayIndex: number;
  variant: "prev" | "next";
}) {
  const trip = useStudioStore((state) => state.trip);
  const setHotelCheckout = useStudioStore((state) => state.setHotelCheckout);
  const hoveredItemId = useStudioStore((state) => state.hoveredItemId);
  const setHoveredItem = useStudioStore((state) => state.setHoveredItem);
  const [editing, setEditing] = React.useState(false);
  const hotel =
    variant === "prev"
      ? previousHotelForDay(trip, dayIndex)
      : tonightHotelForDay(trip, dayIndex);
  const stay = hotel?.hotelStay;
  const checksOutToday =
    variant === "next" &&
    !hotel &&
    previousHotelForDay(trip, dayIndex)?.hotelStay?.checkOutDay === dayIndex;
  const inheritedFromEarlier = Boolean(stay && stay.checkInDay < dayIndex);
  const continuing = variant === "next" && inheritedFromEarlier;
  const dayCount = trip.days.length;
  const checkoutOptions = React.useMemo(() => {
    const start = dayIndex + 1;
    return Array.from({ length: Math.max(0, dayCount - start + 1) }, (_, index) => {
      const value = start + index;
      return { value, label: value >= dayCount ? "行程结束退房" : `Day ${value + 1} 退房` };
    });
  }, [dayIndex, dayCount]);

  const isPrev = variant === "prev";
  const testId = `${isPrev ? "hotel-prev" : "hotel-next"}-${dayIndex}`;

  return (
    <div
      data-testid={testId}
      data-hotel-item-id={hotel?.id ?? ""}
      data-hotel-name={hotel?.title ?? ""}
      data-hotel-lat={hotel?.geo?.lat ?? ""}
      data-hotel-lng={hotel?.geo?.lng ?? ""}
      data-hotel-inherited={inheritedFromEarlier ? "true" : "false"}
      onPointerEnter={() => {
        if (hotel) setHoveredItem(hotel.id);
      }}
      onPointerLeave={() => setHoveredItem(null)}
      className={cn(
        "rounded-xl border px-2.5 py-2 transition-colors",
        isPrev
          ? "border-stone-400/30 bg-stone-500/[0.055] dark:border-stone-400/20 dark:bg-stone-400/[0.05]"
          : "border-violet-500/25 bg-violet-500/[0.045]",
        hotel && hoveredItemId === hotel.id && "ring-1 ring-clay/25",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={cn(
            "flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.13em]",
            isPrev ? "text-stone-600 dark:text-stone-300" : "text-violet-600 dark:text-violet-300",
          )}
        >
          {isPrev ? <BedDouble className="h-2.5 w-2.5" /> : <Moon className="h-2.5 w-2.5" />}
          {isPrev ? "🛏️ 昨夜酒店（起点）" : "🌙 今夜酒店（终点）"}
        </span>
        {inheritedFromEarlier ? (
          <span
            data-testid={`hotel-inherit-badge-${dayIndex}-${variant}`}
            className="rounded-full border border-moss/25 bg-moss/[0.07] px-1.5 py-0.5 font-mono text-[7px] text-moss"
          >
            {continuing ? "续住" : "自动继承"}
          </span>
        ) : hotel ? (
          <span className="font-mono text-[7px] uppercase tracking-wider text-muted-foreground/50">
            {stay ? `${stay.checkOutDay - stay.checkInDay} 晚` : "已设置"}
          </span>
        ) : null}
      </div>

      {hotel ? (
        <div className="mt-1.5">
          <p className="truncate text-[10.5px] font-medium">{hotel.title}</p>
          <AddressLine
            address={stay?.address ?? hotel.note}
            lat={hotel.geo?.lat}
            lng={hotel.geo?.lng}
          />
          <div className="mt-1 flex items-center justify-between gap-1 border-t border-border/40 pt-1">
            <span className="flex items-center gap-1 font-mono text-[7.5px] text-muted-foreground">
              <CalendarClock className="h-2.5 w-2.5" />
              D{stay ? stay.checkInDay + 1 : dayIndex + 1} → D
              {stay ? Math.min(stay.checkOutDay + 1, dayCount) : dayIndex + 2}
            </span>
            {!isPrev ? (
              <select
                value={stay?.checkOutDay ?? dayIndex + 1}
                onChange={(event) =>
                  hotel && setHotelCheckout(hotel.id, Number(event.target.value))
                }
                data-testid={`hotel-connect-${dayIndex}`}
                className="h-5 max-w-[116px] rounded border border-border bg-card px-1 font-mono text-[7.5px] text-muted-foreground outline-none"
                title="连住至第 X 天，一键填充后续日期"
              >
                {checkoutOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    连住至 {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-mono text-[7.5px] text-muted-foreground/50">
                {inheritedFromEarlier ? "自动续住" : "本日入住"}
              </span>
            )}
          </div>
          {!isPrev ? (
            <button
              type="button"
              onClick={() => setEditing((value) => !value)}
              className="mt-1 flex items-center gap-1 font-mono text-[7.5px] text-muted-foreground hover:text-clay"
              data-testid={`hotel-edit-${dayIndex}`}
            >
              <Pencil className="h-2.5 w-2.5" />
              {editing ? "收起编辑" : "更换今夜酒店"}
              <ChevronDown className={cn("h-2.5 w-2.5 transition-transform", editing && "rotate-180")} />
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-1.5">
          {isPrev ? (
            <p className="text-[9px] text-muted-foreground/70">
              昨夜没有登记酒店；在前一天的「今夜酒店」填写后会自动继承到这里。
            </p>
          ) : (
            <p className="text-[9px] text-muted-foreground/70">
              {checksOutToday
                ? "今日退房；如果继续住，请重新设置今夜酒店。"
                : "还未安排今夜住宿，输入名称即可自动补全地址与坐标。"}
            </p>
          )}
          {!isPrev ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              data-testid={`hotel-add-${dayIndex}`}
              className="mt-1.5 flex h-6 w-full items-center justify-center gap-1 rounded-md border border-dashed border-violet-500/35 text-[9px] text-violet-600 transition-colors hover:bg-violet-500/[0.06] dark:text-violet-300"
            >
              <BedDouble className="h-3 w-3" />
              设置今夜酒店
            </button>
          ) : null}
        </div>
      )}

      {!isPrev && editing ? (
        <HotelEditor
          dayIndex={dayIndex}
          trip={trip}
          initialName={continuing ? "" : hotel?.title ?? ""}
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </div>
  );
}
