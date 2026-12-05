"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  BedDouble,
  CalendarRange,
  Clock3,
  Footprints,
  Gauge,
  MapPinned,
  Moon,
  Navigation,
  Route,
  Sparkles,
  Timer,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useStudioStore } from "@/store/studio-store";
import { projectToGeoEntities, type DayMapEntity } from "@/lib/routing";
import { centerOf } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { categoryMeta } from "@/components/studio/library-panel";

const StudioMap = dynamic(() => import("@/components/studio/studio-map"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-muted/50">
      <span className="font-mono text-[9px] text-muted-foreground">
        正在准备地图引擎…
      </span>
    </div>
  ),
});

function markerMeta(marker: DayMapEntity) {
  if (marker.markerKind === "hotel-prev") {
    return {
      label: "昨夜起点",
      icon: BedDouble,
      color: "text-stone-500",
      bg: "bg-stone-500/10",
    };
  }
  if (marker.markerKind === "hotel-next") {
    return {
      label: "今夜下榻",
      icon: Moon,
      color: "text-violet-500",
      bg: "bg-violet-500/10",
    };
  }
  if (marker.markerKind === "restaurant") {
    return {
      label: "餐厅",
      icon: UtensilsCrossed,
      color: "text-amber-600",
      bg: "bg-amber-500/10",
    };
  }
  const meta = categoryMeta.attraction;
  return { label: "景点", icon: meta.icon, color: meta.color, bg: meta.bg };
}

export function DayMapPanel() {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const setSelectedDay = useStudioStore((state) => state.setSelectedDay);
  const activeItemId = useStudioStore((state) => state.activeItemId);
  const hoveredItemId = useStudioStore((state) => state.hoveredItemId);
  const setHoveredItem = useStudioStore((state) => state.setHoveredItem);
  const selectItem = useStudioStore((state) => state.selectItem);
  const focusItem = useStudioStore((state) => state.focusItem);
  const openDetail = useStudioStore((state) => state.openDetail);
  const dayLegs = useStudioStore((state) => state.dayLegs);
  const dayRoutes = useStudioStore((state) => state.dayRoutes);
  const routing = useStudioStore((state) => state.routing);
  const [scope, setScope] = React.useState<"day" | "all">("day");
  const [popupKey, setPopupKey] = React.useState<string | null>(null);

  function markerKey(marker: DayMapEntity) {
    return `${marker.dayIndex}:${marker.markerKind}:${marker.itemId}`;
  }

  const markers = React.useMemo(
    () => projectToGeoEntities(trip, scope === "all" ? "all" : selectedDay),
    [trip, selectedDay, scope],
  );

  const routes = React.useMemo(() => {
    if (scope === "all") {
      return trip.days.flatMap((day) => {
        const route = dayRoutes[day.index];
        return route ? [{ day: day.index, route }] : [];
      });
    }
    const route = dayRoutes[selectedDay];
    return route ? [{ day: selectedDay, route }] : [];
  }, [dayRoutes, selectedDay, scope, trip.days]);

  const center = React.useMemo<[number, number]>(() => {
    if (markers.length) {
      const value = centerOf(markers.map((marker) => marker.coordinates));
      return [value.lng, value.lat];
    }
    if (trip.entities.length) {
      const value = centerOf(trip.entities.map((entity) => entity.coordinates));
      return [value.lng, value.lat];
    }
    return [135.7681, 35.0116];
  }, [markers, trip.entities]);

  const legs = dayLegs[selectedDay];
  const selectedRoute = dayRoutes[selectedDay] ?? null;
  const popup = markers.find(
    (marker) => markerKey(marker) === popupKey && marker.dayIndex !== undefined,
  );
  const dayMarkers =
    scope === "all"
      ? markers
      : markers.filter((marker) => marker.dayIndex === selectedDay);

  function selectMarker(marker: DayMapEntity) {
    selectItem(marker.itemId);
    if (scope === "all") setSelectedDay(marker.dayIndex);
    setPopupKey(markerKey(marker));
  }

  function locate(marker: DayMapEntity) {
    if (scope === "all") setSelectedDay(marker.dayIndex);
    focusItem(marker.itemId);
    setPopupKey(null);
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden border-border/70 bg-background/50 lg:border-l">
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Route className="h-3.5 w-3.5 text-sky" strokeWidth={1.7} />
            <span className="eyebrow">Live Route</span>
          </div>
          <h2 className="mt-1 text-[15px] font-medium">
            实时联动地图
            <span className="ml-2 font-mono text-[9px] font-normal text-muted-foreground">
              {scope === "all" ? "ALL DAYS" : `D${selectedDay + 1}`}
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-1">
          <span className={cn("h-1.5 w-1.5 rounded-full", routing ? "bg-amber-500" : "bg-moss")} />
          <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground">
            MapLibre
          </span>
        </div>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center gap-1 overflow-x-auto px-4 py-2.5">
          <button
            type="button"
            onClick={() => setScope("all")}
            data-testid="map-scope-all"
            className={cn(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 transition-all",
              scope === "all"
                ? "border-foreground/20 bg-foreground text-background"
                : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <CalendarRange className="h-3 w-3" />
            <span className="font-mono text-[9px] font-medium">全部日期</span>
          </button>
          {trip.days.map((day) => (
            <button
              key={day.date}
              type="button"
              data-testid={`map-scope-day-${day.index}`}
              onClick={() => {
                setScope("day");
                setSelectedDay(day.index);
              }}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 transition-all",
                scope === "day" && selectedDay === day.index
                  ? "border-foreground/20 bg-foreground text-background"
                  : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <span className="font-mono text-[9px] font-medium">D{day.index + 1}</span>
              <span
                className={cn(
                  "font-mono text-[8px]",
                  scope === "day" && selectedDay === day.index
                    ? "text-background/55"
                    : "text-muted-foreground/50",
                )}
              >
                {day.date.slice(5)}
              </span>
            </button>
          ))}
        </div>

        <div className="px-4">
          <div
            data-testid="studio-map-frame"
            className="map-fade relative h-[340px] overflow-hidden rounded-xl border border-border/80 bg-muted shadow-card"
          >
            <StudioMap
              className="absolute inset-0"
              markers={markers}
              routes={routes}
              selectedItemId={activeItemId}
              hoveredItemId={hoveredItemId}
              center={center}
              onMarkerClick={selectMarker}
              onMarkerHover={(itemId) => {
                if (itemId) setHoveredItem(itemId);
                else setHoveredItem(null);
              }}
            />

            {popup ? (
              <div
                data-testid="map-stop-popup"
                data-item-id={popup.itemId}
                className="absolute bottom-2 right-2 z-20 w-[224px] overflow-hidden rounded-xl border border-border/80 bg-card/95 shadow-float backdrop-blur-md"
              >
                <div className="flex items-start gap-2 p-2.5">
                  <SafeImage
                    src={popup.image}
                    fallback="/art/globe-cover.svg"
                    alt={popup.name}
                    width={200}
                    containerClassName="h-11 w-11 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground">
                      {popup.markerKind === "hotel-prev"
                        ? "昨夜起点"
                        : popup.markerKind === "hotel-next"
                          ? "今夜下榻"
                          : `D${popup.dayIndex + 1} · ${popup.markerKind === "restaurant" ? "餐厅" : "景点"}`}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] font-medium">
                      {popup.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 font-mono text-[8px] text-muted-foreground">
                      <Clock3 className="h-2.5 w-2.5" />
                      {popup.timeLabel ?? "—"}
                      {popup.ratingText ? (
                        <>
                          <span className="text-border">/</span>
                          {popup.ratingText}★
                        </>
                      ) : null}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopupKey(null)}
                    className="grid h-5 w-5 shrink-0 place-items-center rounded text-muted-foreground/50 hover:text-foreground"
                    aria-label="关闭浮层"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
                <div className="flex divide-x divide-border border-t border-border/70">
                  <button
                    type="button"
                    data-testid="map-popup-detail"
                    onClick={() => {
                      openDetail(popup.itemId);
                      setPopupKey(null);
                    }}
                    className="flex flex-1 items-center justify-center gap-1 py-1.5 text-[8.5px] text-clay hover:bg-clay/[0.05]"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    查看完整档案
                  </button>
                  <button
                    type="button"
                    data-testid="map-popup-locate"
                    onClick={() => locate(popup)}
                    className="flex flex-1 items-center justify-center gap-1 py-1.5 text-[8.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <Navigation className="h-2.5 w-2.5" />
                    定位时间轴
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mx-4 mt-3 grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-card/50">
          <div className="px-3 py-2.5">
            <p className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground">
              <Gauge className="h-2.5 w-2.5" /> Distance
            </p>
            <p className="mt-1 font-mono text-[15px] tabular-nums">
              {selectedRoute ? selectedRoute.distanceKm.toFixed(1) : legs ? legs.distanceKm.toFixed(1) : "—"}
              <span className="ml-0.5 text-[9px] text-muted-foreground">km</span>
            </p>
          </div>
          <div className="px-3 py-2.5">
            <p className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground">
              <Timer className="h-2.5 w-2.5" /> Drive
            </p>
            <p className="mt-1 font-mono text-[15px] tabular-nums">
              {selectedRoute ? Math.round(selectedRoute.durationMin) : legs ? Math.round(legs.durationMin) : "—"}
              <span className="ml-0.5 text-[9px] text-muted-foreground">min</span>
            </p>
          </div>
          <div className="px-3 py-2.5">
            <p className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground">
              <MapPinned className="h-2.5 w-2.5" /> Stops
            </p>
            <p className="mt-1 font-mono text-[15px] tabular-nums">
              {dayMarkers.length}
              <span className="ml-0.5 text-[9px] text-muted-foreground">pts</span>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-2">
          <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground/60">
            {routing
              ? "Routing…"
              : selectedRoute?.source === "osrm" || legs?.source === "osrm"
                ? "OSRM live"
                : "Haversine est."}
          </span>
          <span className="flex items-center gap-1 font-mono text-[8px] text-muted-foreground/50">
            <Navigation className="h-2.5 w-2.5" />
            {selectedRoute
              ? `${selectedRoute.distanceKm.toFixed(1)} km · ${Math.round(selectedRoute.durationMin)} min`
              : markers.length < 2
                ? "单点停留"
                : "—"}
          </span>
        </div>

        {dayRoutes[selectedDay]?.notice ? (
          <div className="mx-4 mb-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-[9px] text-muted-foreground">
            {dayRoutes[selectedDay]?.notice}
          </div>
        ) : null}

        <div className="px-4 pb-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="eyebrow">
              {scope === "all" ? "All markers / 全部点位" : "Stop order / 当日序列"}
            </p>
            <span className="font-mono text-[8px] text-muted-foreground/50">
              {scope === "all" ? `${markers.length} markers` : trip.days[selectedDay]?.title ?? "自由安排"}
            </span>
          </div>
          {dayMarkers.length ? (
            <ol className="space-y-1">
              {dayMarkers.map((marker) => {
                const meta = markerMeta(marker);
                const Icon = meta.icon;
                const selected = activeItemId === marker.itemId;
                return (
                  <li key={markerKey(marker)}>
                    <button
                      type="button"
                      onClick={() => {
                        selectMarker(marker);
                      }}
                      onPointerEnter={() => setHoveredItem(marker.itemId)}
                      onPointerLeave={() => setHoveredItem(null)}
                      data-testid={`map-stop-row-${marker.itemId}`}
                      className={cn(
                        "group flex w-full items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left transition-all",
                        selected
                          ? "border-clay/25 bg-clay/[0.05]"
                          : "border-transparent hover:border-border hover:bg-card",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-5 w-5 shrink-0 place-items-center rounded-full border font-mono text-[8px]",
                          marker.markerKind === "hotel-prev"
                            ? "border-stone-400/40 bg-stone-500/10 text-stone-600"
                            : marker.markerKind === "hotel-next"
                              ? "border-violet-500/30 bg-violet-500/10 text-violet-600"
                              : selected
                                ? "border-clay bg-clay text-white"
                                : "border-border bg-card text-muted-foreground",
                        )}
                      >
                        {marker.order ?? (marker.markerKind === "hotel-prev" ? "🛏" : "🌙")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <Icon className={cn("h-2.5 w-2.5", meta.color)} strokeWidth={1.8} />
                          <span className="truncate text-[10.5px] font-medium">
                            {marker.name}
                          </span>
                          {scope === "all" ? (
                            <Badge variant="outline" className="h-3.5 px-1 font-mono text-[7px]">
                              D{marker.dayIndex + 1}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[8px] text-muted-foreground">
                          <Clock3 className="h-2.5 w-2.5" />
                          {marker.timeLabel ?? "—"}
                          <span className="text-border">/</span>
                          {meta.label}
                          {marker.ratingText ? (
                            <>
                              <span className="text-border">/</span>
                              {marker.ratingText}★
                            </>
                          ) : null}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground/25 transition-colors group-hover:text-muted-foreground/60" />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
              <Footprints className="mx-auto h-5 w-5 text-muted-foreground/25" />
              <p className="mt-2 text-[10px] text-muted-foreground">
                这一天还没有可定位的节点
              </p>
              <p className="mt-1 text-[9px] text-muted-foreground/55">
                填写酒店或从素材库添加景点后，路线会自动计算
              </p>
            </div>
          )}
        </div>

        <div className="mx-4 mb-4 flex items-start gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2">
          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-clay" />
          <p className="text-[9px] leading-relaxed text-muted-foreground">
            路线优先调用 OSRM（2.5s 超时）；超时立即按球面距离 × 1.3、35km/h 估算。
            底图默认 OpenFreeMap 矢量街道，CARTO 已移除，矢量不可用时秒切 Esri 栅格；
            右上角可切换街道 / 卫星 / 暗色。
          </p>
        </div>
      </div>
    </section>
  );
}

/** Backwards-compatible alias for earlier imports. */
export const MapPanel = DayMapPanel;
