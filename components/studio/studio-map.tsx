"use client";

import * as React from "react";
import maplibregl, {
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Layers3, Loader2, Map as MapIcon, Moon, Satellite } from "lucide-react";
import type { RouteResult } from "@/types/schema";
import type { DayMapEntity } from "@/lib/routing";
import { bboxOf } from "@/lib/geo";
import { cn } from "@/lib/utils";

export type BasemapMode = "street" | "satellite" | "dark";

export interface StudioMapProps {
  markers: DayMapEntity[];
  routes: Array<{ day: number; route: RouteResult }>;
  selectedItemId: string | null;
  hoveredItemId?: string | null;
  center: [number, number];
  onMarkerClick: (marker: DayMapEntity) => void;
  onMarkerHover?: (itemId: string | null) => void;
  className?: string;
}

const POSITRON = "https://tiles.openfreemap.org/styles/positron";
const PROBE_TIMEOUT = 1800;
const FLOW_COLORS = ["#d05a42", "#3b7ea1", "#7c5cc4", "#5c8a5e", "#b7791f", "#9a4b70"];

/**
 * The instant street fallback must look like a street map, not a satellite
 * image. Esri World Street Map is a bright cartographic basemap (roads, water,
 * parks, labels baked in), keeping it visually distinct from World Imagery and
 * the dark Canvas style.
 */
const RASTER_STREET_STYLE = {
  version: 8,
  name: "Meridian Instant Streets",
  sources: {
    base: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Tiles © Esri — World Street Map",
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#eef0e9" } },
    {
      id: "base",
      type: "raster",
      source: "base",
      paint: {
        "raster-saturation": -0.08,
        "raster-brightness-max": 0.98,
        "raster-contrast": 0.02,
      },
    },
  ],
} as unknown as StyleSpecification;

const SATELLITE_STYLE = {
  version: 8,
  name: "Meridian Satellite",
  sources: {
    satellite: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0b1c20" } },
    {
      id: "satellite",
      type: "raster",
      source: "satellite",
      paint: {
        "raster-brightness-max": 0.82,
        "raster-saturation": -0.15,
        "raster-contrast": 0.06,
      },
    },
  ],
} as unknown as StyleSpecification;

const DARK_STYLE = {
  version: 8,
  name: "Meridian Dark Streets",
  sources: {
    base: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 16,
      attribution: "Tiles © Esri — Dark Gray Canvas",
    },
    labels: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 16,
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0c1114" } },
    {
      id: "base",
      type: "raster",
      source: "base",
      paint: { "raster-brightness-max": 0.9, "raster-saturation": -0.25 },
    },
    { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.78 } },
  ],
} as unknown as StyleSpecification;

const RASTER_LABELS: Record<BasemapMode, string> = {
  street: "OpenFreeMap · Positron",
  satellite: "Esri Imagery · 卫星",
  dark: "Esri Dark Gray · 暗色",
};

const STREET_RASTER_LABEL = "Esri World Street Map · 街道";

async function probePositron(): Promise<boolean> {
  try {
    const response = await fetch(POSITRON, {
      signal: AbortSignal.timeout(PROBE_TIMEOUT),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return false;
    const data = (await response.json()) as {
      version?: number;
      sources?: unknown;
      layers?: unknown;
    };
    return Boolean(data.version && data.sources && data.layers);
  } catch {
    return false;
  }
}

function markerLabel(marker: DayMapEntity) {
  if (marker.markerKind === "hotel-prev") return `昨夜起点 · ${marker.name}`;
  if (marker.markerKind === "hotel-next") return `今夜下榻 · ${marker.name}`;
  if (marker.markerKind === "restaurant") {
    return `${marker.order ?? ""} · ${marker.name}${marker.ratingText ? ` · ${marker.ratingText}★` : ""}`;
  }
  return `${marker.order ?? ""} · ${marker.name}`;
}

function markerGlyph(marker: DayMapEntity) {
  if (marker.markerKind === "hotel-prev") return "🛏";
  if (marker.markerKind === "hotel-next") return "🌙";
  return String(marker.order ?? 1);
}

function buildMarkerElement(marker: DayMapEntity) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `meridian-pin meridian-pin--${marker.markerKind}`;
  button.dataset.markerKind = marker.markerKind;
  button.dataset.itemId = marker.itemId;
  button.dataset.dayIndex = String(marker.dayIndex);
  button.dataset.name = marker.name;
  if (marker.order !== undefined) button.dataset.order = String(marker.order);
  button.setAttribute("aria-label", markerLabel(marker));

  const pin = document.createElement("span");
  pin.className = "meridian-pin__dot";
  const glyph = document.createElement("span");
  glyph.className = "meridian-pin__glyph";
  glyph.textContent = markerGlyph(marker);
  pin.append(glyph);
  if (marker.markerKind === "restaurant") {
    const fork = document.createElement("span");
    fork.className = "meridian-pin__badge";
    fork.textContent = "🍽";
    pin.append(fork);
  }
  if (marker.markerKind === "hotel-prev" || marker.markerKind === "hotel-next") {
    const bed = document.createElement("span");
    bed.className = "meridian-pin__badge";
    bed.textContent = marker.markerKind === "hotel-next" ? "★" : "⌂";
    pin.append(bed);
  }

  const label = document.createElement("span");
  label.className = "meridian-pin__label";
  const role = document.createElement("b");
  role.textContent =
    marker.markerKind === "hotel-prev"
      ? "昨夜起点"
      : marker.markerKind === "hotel-next"
        ? "今夜下榻"
        : marker.markerKind === "restaurant"
          ? `${marker.order ?? ""}`
          : `${marker.order ?? ""}`;
  const name = document.createElement("span");
  name.textContent = marker.name;
  label.append(role, name);
  if (marker.ratingText) {
    const rating = document.createElement("em");
    rating.textContent = `${marker.ratingText}★`;
    label.append(rating);
  }
  button.append(pin, label);
  return button;
}

export default function StudioMap({
  markers,
  routes,
  selectedItemId,
  hoveredItemId,
  center,
  onMarkerClick,
  onMarkerHover,
  className,
}: StudioMapProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<MapLibreMap | null>(null);
  const markersRef = React.useRef<Array<{ marker: maplibregl.Marker; element: HTMLButtonElement }>>([]);
  const loadedRef = React.useRef(false);
  const routeDataRef = React.useRef(routes);
  const clickRef = React.useRef(onMarkerClick);
  const hoverRef = React.useRef(onMarkerHover);
  const switchTokenRef = React.useRef(0);
  const flowTimerRef = React.useRef<number | undefined>(undefined);
  const vectorFallbackTimerRef = React.useRef<number | undefined>(undefined);
  const [loaded, setLoaded] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [mode, setMode] = React.useState<BasemapMode>("street");
  const [activeLabel, setActiveLabel] = React.useState(RASTER_LABELS.street);
  const [sourceLabel, setSourceLabel] = React.useState("栅格已就绪 · 矢量加载中");
  const [fallback, setFallback] = React.useState(false);

  routeDataRef.current = routes;
  clickRef.current = onMarkerClick;
  hoverRef.current = onMarkerHover;

  /* ---------------- route layers ---------------- */

  const clearRouteLayers = React.useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getStyle()) return;
    for (const layer of [...(map.getStyle().layers ?? [])]) {
      if (layer.id.startsWith("meridian-route")) {
        try {
          map.removeLayer(layer.id);
        } catch {
          /* already removed */
        }
      }
    }
    for (const key of Object.keys(map.getStyle().sources ?? {})) {
      if (key.startsWith("meridian-route")) {
        try {
          map.removeSource(key);
        } catch {
          /* already removed */
        }
      }
    }
  }, []);

  const addRouteLayers = React.useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getStyle()) return;
    clearRouteLayers();
    const list = routeDataRef.current.filter(
      (entry) => entry.route && entry.route.geometry.coordinates.length >= 2,
    );
    list.forEach((entry, index) => {
      const sourceId = `meridian-route-${entry.day}`;
      const color = FLOW_COLORS[index % FLOW_COLORS.length]!;
      try {
        map.addSource(sourceId, {
          type: "geojson",
          data: {
            type: "Feature",
            properties: { day: entry.day },
            geometry: entry.route!.geometry,
          },
        });
        map.addLayer({
          id: `meridian-route-casing-${entry.day}`,
          type: "line",
          source: sourceId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#ffffff",
            "line-width": list.length > 1 ? 5.5 : 8,
            "line-opacity": list.length > 1 ? 0.55 : 0.88,
          },
        });
        map.addLayer({
          id: `meridian-route-line-${entry.day}`,
          type: "line",
          source: sourceId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": color,
            "line-width": list.length > 1 ? 2.2 : 3.2,
            "line-opacity": 0.95,
          },
        });
        map.addLayer({
          id: `meridian-route-flow-${entry.day}`,
          type: "line",
          source: sourceId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#fffdf8",
            "line-width": list.length > 1 ? 1 : 1.4,
            "line-opacity": 0.7,
            "line-dasharray": [0, 4, 3],
          },
        });
      } catch {
        /* style may still be settling */
      }
    });
  }, [clearRouteLayers]);

  React.useEffect(() => {
    if (!loaded) return;
    addRouteLayers();
  }, [routes, loaded, addRouteLayers]);

  React.useEffect(() => {
    window.clearInterval(flowTimerRef.current);
    if (!loaded) return;
    const patterns = [
      [0, 4, 3],
      [0.8, 4, 2.2],
      [1.6, 4, 1.4],
      [2.4, 4, 0.6],
      [3.2, 3, 0],
    ];
    let cursor = 0;
    flowTimerRef.current = window.setInterval(() => {
      const map = mapRef.current;
      if (!map || !map.isStyleLoaded()) return;
      cursor = (cursor + 1) % patterns.length;
      for (const layer of map.getStyle().layers ?? []) {
        if (!layer.id.startsWith("meridian-route-flow-")) continue;
        try {
          map.setPaintProperty(layer.id, "line-dasharray", patterns[cursor]);
        } catch {
          /* ignore */
        }
      }
    }, 180);
    return () => window.clearInterval(flowTimerRef.current);
  }, [loaded]);

  /**
   * Apply the OpenFreeMap vector street style with a hard fallback: if
   * `style.load` does not arrive within 2.5s (tiles unreachable), restore the
   * bright Esri World Street Map raster so the canvas never goes blank.
   */
  const applyVectorStreet = React.useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    window.clearTimeout(vectorFallbackTimerRef.current);
    loadedRef.current = false;
    const token = switchTokenRef.current;
    vectorFallbackTimerRef.current = window.setTimeout(() => {
      if (token !== switchTokenRef.current) return;
      if (!mapRef.current || loadedRef.current) return;
      setFallback(true);
      setActiveLabel(STREET_RASTER_LABEL);
      setSourceLabel("Esri World Street Map 栅格兜底");
      mapRef.current.setStyle(RASTER_STREET_STYLE, { diff: false });
    }, 2500);
    map.setStyle(POSITRON, { diff: false });
  }, []);

  /* ---------------- map boot ---------------- */

  React.useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;

    (async () => {
      if (cancelled || !containerRef.current) return;
      // Raster first: the map is usable before any vector style resolves.
      map = new maplibregl.Map({
        container: containerRef.current,
        style: RASTER_STREET_STYLE,
        center,
        zoom: 12,
        attributionControl: false,
      });
      mapRef.current = map;

      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }),
        "bottom-right",
      );
      map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

      map.on("style.load", () => {
        loadedRef.current = true;
        setLoaded(true);
        setSwitching(false);
        addRouteLayers();
      });
      map.on("load", () => {
        loadedRef.current = true;
        setLoaded(true);
        addRouteLayers();
      });
      map.on("error", (event) => {
        if (!loadedRef.current) console.warn("[map] basemap issue", event.error);
      });

      const observer = new ResizeObserver(() => map?.resize());
      observer.observe(containerRef.current);
      map.once("remove", () => observer.disconnect());

      // Background upgrade from instant raster to OpenFreeMap vector.
      const vector = await probePositron();
      if (cancelled || !mapRef.current) return;
      const bootToken = switchTokenRef.current;
      if (vector) {
        try {
          setSourceLabel("OpenFreeMap 矢量瓦片");
          setFallback(false);
          applyVectorStreet();
        } catch {
          setFallback(true);
          setActiveLabel(STREET_RASTER_LABEL);
          setSourceLabel("Esri World Street Map 栅格兜底");
        }
      } else {
        if (bootToken !== switchTokenRef.current) return;
        setFallback(true);
        setActiveLabel(STREET_RASTER_LABEL);
        setSourceLabel("Esri World Street Map 栅格兜底");
      }
    })();

    return () => {
      cancelled = true;
      window.clearInterval(flowTimerRef.current);
      window.clearTimeout(vectorFallbackTimerRef.current);
      markersRef.current.forEach((entry) => entry.marker.remove());
      markersRef.current = [];
      if (map) map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- markers ---------------- */

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    markersRef.current.forEach((entry) => entry.marker.remove());
    markersRef.current = markers.map((marker) => {
      const element = buildMarkerElement(marker);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        clickRef.current(marker);
      });
      element.addEventListener("pointerenter", () => hoverRef.current?.(marker.itemId));
      element.addEventListener("pointerleave", () => hoverRef.current?.(null));
      const instance = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat([marker.coordinates.lng, marker.coordinates.lat])
        .addTo(map);
      return { marker: instance, element };
    });
    return () => {
      markersRef.current.forEach((entry) => entry.marker.remove());
      markersRef.current = [];
    };
  }, [markers, loaded]);

  React.useEffect(() => {
    const active = new Set(
      [selectedItemId, hoveredItemId].filter(Boolean) as string[],
    );
    markersRef.current.forEach(({ element }) => {
      const id = element.dataset.itemId ?? "";
      const day = element.dataset.dayIndex ?? "";
      const role = element.dataset.markerKind ?? "";
      const composite = `${day}:${role}:${id}`;
      element.classList.toggle(
        "meridian-pin--active",
        active.has(id) || active.has(composite),
      );
      element.classList.toggle(
        "meridian-pin--selected",
        selectedItemId === id || selectedItemId === composite,
      );
    });
  }, [markers, selectedItemId, hoveredItemId, loaded]);

  /* ---------------- fitBounds ---------------- */

  const markerKey = markers
    .map((marker) => `${marker.dayIndex}:${marker.markerKind}:${marker.itemId}`)
    .join("|");

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (markers.length === 0) {
      map.easeTo({ center, zoom: 12, duration: 650 });
      return;
    }
    if (markers.length === 1) {
      const marker = markers[0]!;
      map.easeTo({
        center: [marker.coordinates.lng, marker.coordinates.lat],
        zoom: 13,
        duration: 650,
      });
      return;
    }
    map.fitBounds(bboxOf(markers.map((marker) => marker.coordinates)), {
      padding: { top: 76, bottom: 76, left: 64, right: 64 },
      maxZoom: 14,
      duration: 750,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerKey, loaded]);

  /* ---------------- style switching ---------------- */

  async function switchBasemap(next: BasemapMode) {
    const map = mapRef.current;
    if (!map || switching) return;
    switchTokenRef.current += 1;
    const token = switchTokenRef.current;
    window.clearTimeout(vectorFallbackTimerRef.current);
    setMode(next);
    setSwitching(true);
    setActiveLabel(RASTER_LABELS[next]);
    loadedRef.current = false;

    if (next === "satellite") {
      setSourceLabel("Esri World Imagery");
      setFallback(false);
      map.setStyle(SATELLITE_STYLE, { diff: false });
      return;
    }
    if (next === "dark") {
      setSourceLabel("Esri Dark Gray Canvas");
      setFallback(false);
      map.setStyle(DARK_STYLE, { diff: false });
      return;
    }

    // Street: keep the instant raster on screen, then upgrade to vector.
    setSourceLabel("街道栅格已就绪 · 探测 OpenFreeMap…");
    map.setStyle(RASTER_STREET_STYLE, { diff: false });
    const vector = await probePositron();
    if (!mapRef.current || token !== switchTokenRef.current) return;
    if (vector) {
      setSourceLabel("OpenFreeMap 矢量瓦片");
      setFallback(false);
      applyVectorStreet();
    } else {
      setFallback(true);
      setActiveLabel(STREET_RASTER_LABEL);
      setSourceLabel("Esri World Street Map 栅格兜底");
    }
  }

  const buttonMap = {
    street: { label: "街道", icon: MapIcon },
    satellite: { label: "卫星", icon: Satellite },
    dark: { label: "暗色", icon: Moon },
  } as const;

  return (
    <div
      className={cn(
        "relative h-full w-full",
        mode === "street" && "meridian-map--street",
        mode === "dark" && "meridian-map--dark",
        className,
      )}
    >
      <div ref={containerRef} className="h-full w-full" />

      <div className="absolute right-2 top-2 z-10">
        <div className="flex items-center gap-0.5 rounded-full border border-white/50 bg-white/85 p-0.5 shadow-card backdrop-blur-md dark:border-white/10 dark:bg-[#0e1513]/90">
          {(["street", "satellite", "dark"] as const).map((value) => {
            const { label, icon: Icon } = buttonMap[value];
            return (
              <button
                key={value}
                type="button"
                data-testid={`basemap-${value}`}
                onClick={() => void switchBasemap(value)}
                disabled={switching}
                aria-pressed={mode === value}
                title={`底图：${label}`}
                className={cn(
                  "flex h-6 items-center gap-1 rounded-full px-2 font-mono text-[8px] transition-colors disabled:opacity-60",
                  mode === value
                    ? "bg-foreground text-background"
                    : "text-foreground/60 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10",
                )}
              >
                {switching && mode === value ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                ) : (
                  <Icon className="h-2.5 w-2.5" strokeWidth={1.7} />
                )}
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">
                  {value === "street" ? "🗺" : value === "satellite" ? "🛰" : "🌙"}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex flex-col items-end gap-0.5">
          <span
            data-testid="basemap-active-label"
            className="rounded border border-white/40 bg-white/75 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-black/45 backdrop-blur dark:border-white/10 dark:bg-black/40 dark:text-white/40"
          >
            <Layers3 className="mr-0.5 inline h-2 w-2" />
            {activeLabel}
          </span>
          <span
            data-testid="basemap-source"
            className="rounded border border-white/35 bg-white/60 px-1.5 py-0.5 font-mono text-[6.5px] text-black/35 backdrop-blur dark:border-white/10 dark:bg-black/35 dark:text-white/35"
          >
            {sourceLabel}
          </span>
        </div>
      </div>

      {!loaded ? (
        <div className="pointer-events-none absolute inset-0 z-[5] grid place-items-center bg-muted/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-[9px] text-muted-foreground shadow-card">
            <Loader2 className="h-3 w-3 animate-spin text-clay" />
            {switching ? "切换底图中…" : "正在绘制街道地图…"}
          </div>
        </div>
      ) : null}

      {fallback && loaded && mode === "street" ? (
        <div className="pointer-events-none absolute bottom-2 left-2 z-10 rounded-md border border-amber-500/20 bg-amber-50/90 px-1.5 py-0.5 font-mono text-[7px] text-amber-800 backdrop-blur dark:bg-amber-950/60 dark:text-amber-300">
          矢量离线 · Esri 街道栅格
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-wrap gap-1">
        {[
          ["hotel-prev", "🛏 昨夜"],
          ["attraction", "🏛 景点"],
          ["restaurant", "🍽 餐厅"],
          ["hotel-next", "🌙 今夜"],
        ].map(([kind, label]) => (
          <span
            key={kind}
            data-testid={`map-legend-${kind}`}
            className={cn(
              "rounded-full border px-1.5 py-0.5 font-mono text-[7px] backdrop-blur",
              kind === "hotel-prev"
                ? "border-stone-400/30 bg-stone-100/85 text-stone-600"
                : kind === "hotel-next"
                  ? "border-violet-500/25 bg-violet-50/85 text-violet-700"
                  : kind === "attraction"
                    ? "border-blue-600/20 bg-blue-50/85 text-blue-700"
                    : "border-amber-500/25 bg-amber-50/85 text-amber-700",
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
