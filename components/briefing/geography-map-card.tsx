"use client";

import * as React from "react";
import maplibregl, {
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import { Compass, CompassIcon, MapPin, Search } from "lucide-react";
import type { CountryBriefing, GeographyProfile } from "@/types/schema";
import { briefingExtraFor } from "@/lib/briefing-extras";
import { cn } from "@/lib/utils";

const TERRAIN_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}";

const TERRAIN_STYLE = {
  version: 8,
  sources: {
    terrain: {
      type: "raster",
      tiles: [TERRAIN_TILES],
      tileSize: 256,
      maxzoom: 15,
      attribution: "Tiles © Esri — World Shaded Relief",
    },
  },
  layers: [
    {
      id: "bg",
      type: "background",
      paint: { "background-color": "rgba(0,0,0,0)" },
    },
    {
      id: "terrain",
      type: "raster",
      source: "terrain",
      paint: {
        "raster-opacity": 1,
        "raster-saturation": -0.05,
        "raster-contrast": 0.22,
        "raster-brightness-max": 0.88,
      },
    },
  ],
} as unknown as StyleSpecification;

const FEATURE_KINDS = new Set([
  "mountain",
  "river",
  "plateau",
  "desert",
  "lake",
  "forest",
]);

type LabelPoint = {
  id: string;
  label: string;
  kind: "capital" | "feature";
  x: number;
  y: number;
  order: number;
};

function mapView(geo: GeographyProfile | null) {
  if (!geo) {
    return { center: [100, 30] as [number, number], zoom: 2.2 };
  }
  const center: [number, number] = [
    (geo.bounds.west + geo.bounds.east) / 2,
    (geo.bounds.south + geo.bounds.north) / 2,
  ];
  const span = Math.max(
    8,
    geo.bounds.east - geo.bounds.west,
    (geo.bounds.north - geo.bounds.south) * 1.35,
  );
  const zoom = Math.max(2.2, Math.min(6.8, Math.log2(360 / span) + 0.15));
  return { center, zoom };
}

function featureLatLng(
  feature: NonNullable<GeographyProfile["features"]>[number],
  geo: GeographyProfile,
) {
  return {
    lng:
      geo.bounds.west +
      ((feature.x ?? 50) / 100) * (geo.bounds.east - geo.bounds.west),
    lat:
      geo.bounds.north -
      ((feature.y ?? 50) / 100) * (geo.bounds.north - geo.bounds.south),
  };
}

function TerrainFallback() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#171611]">
      <svg
        viewBox="0 0 720 480"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="h-full w-full opacity-80"
      >
        <defs>
          <pattern id="terrain-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M48 0H0V48"
              fill="none"
              stroke="#b89a6a"
              strokeOpacity=".18"
              strokeWidth=".8"
            />
          </pattern>
          <radialGradient id="terrain-paper" cx="50%" cy="44%" r="78%">
            <stop offset="0" stopColor="#3b3325" />
            <stop offset=".65" stopColor="#241f18" />
            <stop offset="1" stopColor="#12110d" />
          </radialGradient>
        </defs>
        <rect width="720" height="480" fill="url(#terrain-paper)" />
        <rect width="720" height="480" fill="url(#terrain-grid)" />
        <g fill="none" stroke="#b08b58" strokeOpacity=".35" strokeWidth="1.1">
          <path d="M-20 338 C110 300 160 366 280 332 S500 292 760 340" />
          <path d="M-20 310 C110 272 160 338 280 304 S500 264 760 312" />
          <path d="M-20 282 C110 244 160 310 280 276 S500 236 760 284" />
          <path d="M-20 254 C110 216 160 282 280 248 S500 208 760 256" />
          <path d="M-20 226 C110 188 160 254 280 220 S500 180 760 228" />
          <path d="M-20 198 C110 160 160 226 280 192 S500 152 760 200" />
        </g>
        <text
          x="690"
          y="456"
          textAnchor="end"
          fill="#d6bd91"
          fillOpacity=".6"
          fontFamily="ui-monospace, monospace"
          fontSize="9"
          letterSpacing="1"
        >
          TERRAIN OFFLINE · 等高线经纬网
        </text>
      </svg>
    </div>
  );
}

export function GeographyMapCard({
  briefing,
}: {
  briefing: CountryBriefing;
}) {
  const geo =
    briefing.geography ??
    briefingExtraFor(briefing.countryCode)?.geography ??
    null;
  const view = mapView(geo);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<MapLibreMap | null>(null);
  const frameRef = React.useRef<number | null>(null);
  const [labels, setLabels] = React.useState<LabelPoint[]>([]);
  const [exploring, setExploring] = React.useState(false);
  const [mapFailed, setMapFailed] = React.useState(false);

  React.useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;
    let map: MapLibreMap | null = null;

    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: TERRAIN_STYLE,
        center: view.center,
        zoom: view.zoom,
        attributionControl: false,
        scrollZoom: false,
        dragPan: false,
        doubleClickZoom: false,
        touchZoomRotate: false,
        boxZoom: false,
        keyboard: false,
      });
      mapRef.current = map;
    } catch (error) {
      console.warn("[briefing] terrain map init failed", error);
      setMapFailed(true);
      return;
    }

    const featurePoints = (geo?.features ?? [])
      .filter((feature) => FEATURE_KINDS.has(feature.kind))
      .slice(0, 3);

    const syncLabels = () => {
      if (!map || cancelled) return;
      const width = containerRef.current?.clientWidth ?? 0;
      const height = containerRef.current?.clientHeight ?? 0;
      if (!width || !height) return;
      const next: LabelPoint[] = [];
      if (geo) {
        const capital = map.project([geo.capital.lng, geo.capital.lat]);
        next.push({
          id: "capital",
          label: geo.capital.name,
          kind: "capital",
          x: capital.x,
          y: capital.y,
          order: 0,
        });
        featurePoints.forEach((feature, index) => {
          const point = featureLatLng(feature, geo);
          const projected = map.project([point.lng, point.lat]);
          next.push({
            id: `feature-${index}`,
            label: feature.label,
            kind: "feature",
            x: projected.x,
            y: projected.y,
            order: index + 1,
          });
        });
      }
      setLabels(next.filter((label) => label.x > -80 && label.x < width + 80 && label.y > -40 && label.y < height + 40));
    };

    const scheduleSync = () => {
      if (frameRef.current !== null) return;
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        syncLabels();
      });
    };

    map.on("load", () => {
      map?.resize();
      if (geo) {
        map?.fitBounds(
          [
            [geo.bounds.west, geo.bounds.south],
            [geo.bounds.east, geo.bounds.north],
          ],
          { padding: 18, duration: 0, maxZoom: 6.5 },
        );
      }
      syncLabels();
    });
    map.on("move", scheduleSync);
    map.on("moveend", scheduleSync);
    map.on("resize", scheduleSync);
    map.on("error", (event) => {
      console.warn("[briefing] terrain map tile issue", event.error);
    });

    const observer = new ResizeObserver(() => {
      map?.resize();
      scheduleSync();
    });
    observer.observe(containerRef.current);

    return () => {
      cancelled = true;
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      observer.disconnect();
      map?.remove();
      mapRef.current = null;
    };
    // The map is intentionally rebuilt only when the active country changes;
    // label updates and explore toggles must not recreate the WebGL context.
  }, [briefing.id]);

  function setMapInteraction(enabled: boolean) {
    const map = mapRef.current;
    if (!map) return;
    const handlers = [
      map.scrollZoom,
      map.dragPan,
      map.doubleClickZoom,
      map.touchZoomRotate,
      map.boxZoom,
      map.keyboard,
    ];
    for (const handler of handlers) {
      if (enabled) handler.enable();
      else handler.disable();
    }
    if (!enabled) map.stop();
    map.getCanvas().style.cursor = enabled ? "grab" : "default";
    setExploring(enabled);
  }

  const center = view.center;
  const terrain = geo?.terrainSummary ?? "地形资料待补";

  return (
    <aside
      data-testid="geography-map-card"
      data-interactive={exploring}
      data-basemap="esri-shaded-relief"
      data-center={`${center[1].toFixed(2)},${center[0].toFixed(2)}`}
      data-zoom={view.zoom.toFixed(2)}
      className="not-prose w-full max-w-none overflow-hidden rounded-2xl border border-border/80 bg-[#11110e] shadow-card lg:max-w-[360px]"
      style={{ maxHeight: 360 }}
    >
      <div className="relative px-10 pb-7 pt-7">
        <div className="relative h-[250px] w-full overflow-hidden rounded-md border border-[#b89a6a]/30 bg-[#171611]">
          <TerrainFallback />
          <div
            ref={containerRef}
            data-testid="geography-maplibre"
            className={cn(
              "absolute inset-0",
              "transition-opacity duration-700",
              mapFailed ? "opacity-0" : "opacity-100",
            )}
            style={{
              filter:
                "sepia(0.4) contrast(1.1) brightness(0.9) saturate(0.55)",
            }}
          />

          {/* dark warm wash + vignette over the map canvas */}
          <div className="pointer-events-none absolute inset-0 bg-[#0b0f0d]/15 mix-blend-multiply" />
          <div className="pointer-events-none absolute inset-0 bg-[#8a5a2e]/10 mix-blend-multiply" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgba(0,0,0,0.36)_100%)]" />

          <div className="absolute left-2 top-2 z-30 flex items-center gap-1 rounded-full border border-[#d0b27d]/25 bg-[#141510]/70 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#d8c19a] backdrop-blur-md">
            <Compass className="h-2 w-2" />
            MAP · {briefing.countryCode}
          </div>

          <button
            type="button"
            data-testid="geography-explore-toggle"
            aria-pressed={exploring}
            onClick={() => setMapInteraction(!exploring)}
            className={cn(
              "absolute right-2 top-2 z-30 inline-flex items-center gap-1 rounded-full border px-2 py-1 font-mono text-[7.5px] uppercase tracking-[0.1em] backdrop-blur-md transition-colors",
              exploring
                ? "border-[#e5b979]/45 bg-[#e5b979]/20 text-[#ffe7b8]"
                : "border-white/15 bg-black/30 text-white/70 hover:text-white",
            )}
          >
            {exploring ? <CompassIcon className="h-2.5 w-2.5" /> : <Search className="h-2.5 w-2.5" />}
            {exploring ? "锁定浏览" : "自由探索"}
          </button>

          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {labels.map((label) => (
              <div
                key={label.id}
                data-testid={
                  label.kind === "capital"
                    ? "geography-capital-pin"
                    : "geography-feature-pin"
                }
                className="absolute"
                style={{
                  left: label.x,
                  top: label.y,
                  transform:
                    label.kind === "capital"
                      ? "translate(-50%, -50%)"
                      : `translate(-50%, ${label.order % 2 === 0 ? "-135%" : "18%"})`,
                }}
              >
                <span
                  className={cn(
                    "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[8px] shadow-sm backdrop-blur-sm",
                    label.kind === "capital"
                      ? "border-[#e5b979]/55 bg-[#201b12]/80 text-[#ffe7b8]"
                      : "border-[#d0b27d]/30 bg-[#141510]/65 text-[#e7d5b5]",
                  )}
                >
                  {label.kind === "capital" ? (
                    <span className="text-[#e5a96a]">★</span>
                  ) : (
                    <span className="h-1 w-1 rounded-full bg-[#c99a60]" />
                  )}
                  {label.label}
                </span>
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute bottom-2 left-2 z-30 max-w-[58%] rounded-md border border-[#d0b27d]/20 bg-[#141510]/70 px-1.5 py-1 text-[7.5px] leading-snug text-[#d9c8a8] backdrop-blur-md">
            <p className="font-mono tracking-[0.06em]">
              {center[1].toFixed(2)}°N · {center[0].toFixed(2)}°E
            </p>
            <p className="mt-0.5 line-clamp-1 text-[#c7b693]">{terrain}</p>
          </div>
        </div>

        <div className="pointer-events-none absolute left-1/2 top-1 z-20 w-[82%] -translate-x-1/2 rounded-md border border-[#d0b27d]/20 bg-[#141510]/80 px-2 py-1 text-center text-[8px] leading-snug text-[#e1d1b1] shadow-sm backdrop-blur-md">
          北：{geo?.neighbors.north ?? "待补"}
        </div>
        <div className="pointer-events-none absolute bottom-1 left-1/2 z-20 w-[82%] -translate-x-1/2 rounded-md border border-[#d0b27d]/20 bg-[#141510]/80 px-2 py-1 text-center text-[8px] leading-snug text-[#e1d1b1] shadow-sm backdrop-blur-md">
          南：{geo?.neighbors.south ?? "待补"}
        </div>
        <div className="pointer-events-none absolute left-0 top-1/2 z-20 w-[38px] -translate-y-1/2 rounded-md border border-[#d0b27d]/20 bg-[#141510]/80 px-1 py-1 text-[8px] leading-snug text-[#e1d1b1] shadow-sm backdrop-blur-md">
          西：{geo?.neighbors.west ?? "待补"}
        </div>
        <div className="pointer-events-none absolute right-0 top-1/2 z-20 w-[38px] -translate-y-1/2 rounded-md border border-[#d0b27d]/20 bg-[#141510]/80 px-1 py-1 text-[8px] leading-snug text-[#e1d1b1] shadow-sm backdrop-blur-md">
          东：{geo?.neighbors.east ?? "待补"}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#3b3021] px-3 py-2 text-[8px] text-[#a99370]">
        <span className="flex items-center gap-1">
          <MapPin className="h-2.5 w-2.5" />
          {geo?.areaKm2
            ? `${geo.areaKm2.toLocaleString("zh-CN")} km²`
            : "面积待补"}
          {geo?.areaComparison ? ` · ${geo.areaComparison}` : ""}
        </span>
        <span className="font-mono uppercase tracking-[0.08em] text-[#77664d]">
          {exploring ? "EXPLORE ON" : "SCROLL LOCKED"} · ESRI RELIEF
        </span>
      </div>
    </aside>
  );
}
