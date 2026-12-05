"use client";

import * as React from "react";
import maplibregl, {
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
// Scoped here instead of app/globals.css so /briefing and /journeys never
// download MapLibre's stylesheet.
import "maplibre-gl/dist/maplibre-gl.css";
import type { AlbumBucket, GlobeMarker } from "@/types/globe";
import { cn } from "@/lib/utils";

const ESRI_IMAGERY =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const LOCAL_COUNTRIES = "/geo/ne-110m-countries.geojson";
const LOCAL_BLUE_MARBLE = "/art/earth-blue-marble.jpg";

export type GlobeStyleMode = "satellite" | "polar";

export type GlobeMapHandle = {
  flyTo: (lng: number, lat: number, zoom: number) => void;
  reset: () => void;
  focusAlbum: (lng: number, lat: number) => void;
  clearPadding: () => void;
  getZoom: () => number;
  getCenter: () => { lng: number; lat: number };
};

type Props = {
  markers: GlobeMarker[];
  styleMode: GlobeStyleMode;
  autoRotate: boolean;
  onAlbumActivate: (bucket: AlbumBucket) => void;
  onClusterActivate?: (marker: GlobeMarker) => void;
  onViewChange: (view: { zoom: number; lng: number; lat: number }) => void;
  onReady?: (handle: GlobeMapHandle) => void;
  onLoaded?: () => void;
};

function graticuleGeoJson(): GeoJSON.FeatureCollection {
  const lines: Array<Array<[number, number]>> = [];
  for (let lng = -180; lng <= 180; lng += 30) {
    lines.push([
      [lng, -80],
      [lng, -60],
      [lng, -40],
      [lng, -20],
      [lng, 0],
      [lng, 20],
      [lng, 40],
      [lng, 60],
      [lng, 80],
    ]);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const ring: Array<[number, number]> = [];
    for (let lng = -180; lng <= 180; lng += 10) ring.push([lng, lat]);
    lines.push(ring);
  }
  return {
    type: "FeatureCollection",
    features: lines.map((coordinates) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates },
    })),
  };
}

const style: StyleSpecification = {
  version: 8,
  name: "Meridian Globe · calibration",
  projection: { type: "globe" },
  sky: {
    "sky-color": "#030708",
    "horizon-color": "#173832",
    "fog-color": "#050c0b",
    "sky-horizon-blend": 0.55,
    "horizon-fog-blend": 0.4,
    "fog-ground-blend": 0.1,
    "atmosphere-blend": 0.72,
  },
  sources: {
    blueMarble: {
      type: "image",
      url: LOCAL_BLUE_MARBLE,
      coordinates: [
        [-180, 85],
        [180, 85],
        [180, -85],
        [-180, -85],
      ],
    },
    satellite: {
      type: "raster",
      tiles: [ESRI_IMAGERY],
      tileSize: 256,
      maxzoom: 18,
      attribution:
        'Imagery © <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics',
    },
    countries: {
      type: "geojson",
      data: LOCAL_COUNTRIES,
    },
    graticule: {
      type: "geojson",
      data: graticuleGeoJson(),
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#030708" },
    },
    {
      id: "blue-marble",
      type: "raster",
      source: "blueMarble",
      paint: {
        "raster-opacity": 1,
        "raster-brightness-min": 0.08,
        "raster-brightness-max": 0.72,
        "raster-saturation": -0.2,
        "raster-contrast": 0.05,
      },
    },
    {
      id: "satellite",
      type: "raster",
      source: "satellite",
      paint: {
        "raster-opacity": 0.94,
        "raster-brightness-max": 0.9,
        "raster-saturation": -0.12,
        "raster-contrast": 0.06,
        "raster-fade-duration": 260,
      },
    },
    {
      id: "country-fill",
      type: "fill",
      source: "countries",
      paint: {
        "fill-color": "#050f0e",
        "fill-opacity": 0,
      },
    },
    {
      id: "country-boundaries",
      type: "line",
      source: "countries",
      paint: {
        "line-color": "#04100d",
        "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.5, 4, 0.9, 8, 1.4],
        "line-opacity": 0.62,
        "line-blur": 0.2,
      },
    },
    {
      id: "graticule",
      type: "line",
      source: "graticule",
      paint: {
        "line-color": "#9bc4b8",
        "line-width": 0.5,
        "line-opacity": 0.16,
      },
    },
  ],
};

function applyStyleMode(map: MapLibreMap, mode: GlobeStyleMode) {
  const satellite = {
    opacity: mode === "satellite" ? 0.94 : 0.1,
    brightness: mode === "satellite" ? 0.9 : 0.34,
    saturation: mode === "satellite" ? -0.12 : -0.62,
    contrast: mode === "satellite" ? 0.06 : 0.3,
  };
  const marine = {
    brightness: mode === "satellite" ? 0.72 : 0.4,
    saturation: mode === "satellite" ? -0.2 : -0.72,
    contrast: mode === "satellite" ? 0.05 : 0.3,
  };
  try {
    map.setPaintProperty("satellite", "raster-opacity", satellite.opacity);
    map.setPaintProperty("satellite", "raster-brightness-max", satellite.brightness);
    map.setPaintProperty("satellite", "raster-saturation", satellite.saturation);
    map.setPaintProperty("satellite", "raster-contrast", satellite.contrast);
    map.setPaintProperty("blue-marble", "raster-brightness-max", marine.brightness);
    map.setPaintProperty("blue-marble", "raster-saturation", marine.saturation);
    map.setPaintProperty("blue-marble", "raster-contrast", marine.contrast);
    map.setPaintProperty("country-fill", "fill-opacity", mode === "polar" ? 0.62 : 0);
    map.setPaintProperty("country-fill", "fill-color", mode === "polar" ? "#030b09" : "#050f0e");
    map.setPaintProperty(
      "country-boundaries",
      "line-color",
      mode === "polar" ? "#78b3a4" : "#04100d",
    );
    map.setPaintProperty(
      "country-boundaries",
      "line-opacity",
      mode === "polar" ? 0.88 : 0.62,
    );
    map.setPaintProperty("graticule", "line-opacity", mode === "polar" ? 0.52 : 0.15);
    map.setPaintProperty(
      "graticule",
      "line-color",
      mode === "polar" ? "#9fe0cf" : "#9bc4b8",
    );
    map.setSky(
      mode === "polar"
        ? {
            "sky-color": "#010305",
            "horizon-color": "#0a211d",
            "fog-color": "#010504",
            "sky-horizon-blend": 0.4,
            "horizon-fog-blend": 0.5,
            "fog-ground-blend": 0.08,
            "atmosphere-blend": 0.38,
          }
        : {
            "sky-color": "#030708",
            "horizon-color": "#173832",
            "fog-color": "#050c0b",
            "sky-horizon-blend": 0.55,
            "horizon-fog-blend": 0.4,
            "fog-ground-blend": 0.1,
            "atmosphere-blend": 0.72,
          },
    );
  } catch {
    /* style not ready yet — re-applied on style.load */
  }
}

function haversineDegrees(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h))) * 180) / Math.PI;
}

function visibleCap(zoom: number) {
  if (zoom < 1.6) return 78;
  if (zoom < 2.4) return 68;
  if (zoom < 3.2) return 58;
  if (zoom < 4.2) return 46;
  if (zoom < 5.4) return 32;
  if (zoom < 7) return 20;
  if (zoom < 9) return 12;
  return 8;
}

function makeClusterElement(
  marker: Extract<GlobeMarker, { kind: "cluster" }>,
): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "globe-cluster-card";
  element.dataset.marker = "cluster";
  element.dataset.regions = String(marker.regions);
  element.setAttribute(
    "aria-label",
    `${marker.title} · ${marker.count} 张照片 · 点击放大`,
  );

  const cover = document.createElement("span");
  cover.className = "globe-cluster-card__cover";
  if (marker.cover) {
    const image = document.createElement("img");
    image.src = marker.cover;
    image.alt = "";
    image.loading = "eager";
    image.onerror = () => image.remove();
    cover.appendChild(image);
  }
  const stack = document.createElement("span");
  stack.className = "globe-cluster-card__stack";
  cover.appendChild(stack);

  const body = document.createElement("span");
  body.className = "globe-cluster-card__body";
  const kicker = document.createElement("span");
  kicker.className = "globe-cluster-card__kicker";
  kicker.textContent = "MERGED ALBUM";
  const title = document.createElement("span");
  title.className = "globe-cluster-card__title";
  title.textContent = marker.title;
  const sub = document.createElement("span");
  sub.className = "globe-cluster-card__sub";
  sub.textContent = `${marker.sublabel} · 点击放大拆分`;
  body.append(kicker, title, sub);

  const badge = document.createElement("span");
  badge.className = "globe-cluster-card__badge";
  badge.textContent = String(marker.count);

  element.append(cover, body, badge);
  return element;
}

function makeAlbumElement(bucket: AlbumBucket): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "globe-album-marker";
  element.dataset.marker = "album";
  element.dataset.district = bucket.district;
  element.setAttribute(
    "aria-label",
    `区域相册 ${bucket.label} · ${bucket.count} 张照片`,
  );

  const cover = document.createElement("span");
  cover.className = "globe-album-marker__cover";
  if (bucket.cover) {
    const image = document.createElement("img");
    image.src = bucket.cover;
    image.alt = "";
    image.loading = "eager";
    image.onerror = () => image.remove();
    cover.appendChild(image);
  }
  const count = document.createElement("span");
  count.className = "globe-album-marker__count";
  count.textContent = String(bucket.count);
  cover.appendChild(count);

  const label = document.createElement("span");
  label.className = "globe-album-marker__label";
  const city = document.createElement("span");
  city.className = "globe-album-marker__city";
  city.textContent = bucket.city;
  const district = document.createElement("span");
  district.className = "globe-album-marker__district";
  district.textContent = `· ${bucket.district}`;
  const place = document.createElement("span");
  place.className = "globe-album-marker__place";
  place.append(city, district);
  const sub = document.createElement("span");
  sub.className = "globe-album-marker__sub";
  sub.textContent = `${bucket.country} · ${bucket.count} 张`;
  label.append(place, sub);

  const stem = document.createElement("span");
  stem.className = "globe-album-marker__stem";

  element.append(cover, label, stem);
  return element;
}

export default function GlobeCanvas({
  markers,
  styleMode,
  autoRotate,
  onAlbumActivate,
  onClusterActivate,
  onViewChange,
  onReady,
  onLoaded,
}: Props) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<MapLibreMap | null>(null);
  const markersRef = React.useRef<
    Array<{ marker: maplibregl.Marker; el: HTMLElement; lat: number; lng: number }>
  >([]);
  const styleModeRef = React.useRef(styleMode);
  const autoRotateRef = React.useRef(autoRotate);
  const onAlbumRef = React.useRef(onAlbumActivate);
  const onClusterRef = React.useRef(onClusterActivate);
  const onViewRef = React.useRef(onViewChange);
  const [ready, setReady] = React.useState(false);
  const [slow, setSlow] = React.useState(false);
  const drawerInsetRef = React.useRef(0);

  styleModeRef.current = styleMode;
  autoRotateRef.current = autoRotate;
  onAlbumRef.current = onAlbumActivate;
  onClusterRef.current = onClusterActivate;
  onViewRef.current = onViewChange;

  React.useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      const next = media.matches ? 440 : 0;
      drawerInsetRef.current = next;
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    if (!containerRef.current) return;
    const compact = window.matchMedia("(max-width: 640px)").matches;
    const initialZoom = compact ? 1.52 : 2.1;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: [58, 27],
      zoom: initialZoom,
      minZoom: 0.8,
      maxZoom: 16,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    mapRef.current = map;

    const handle: GlobeMapHandle = {
      flyTo: (lng, lat, zoom) => {
        mapRef.current?.flyTo({
          center: [lng, lat],
          zoom,
          duration: 1900,
          essential: true,
        });
      },
      reset: () => {
        mapRef.current?.flyTo({
          center: [58, 27],
          zoom: initialZoom,
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          duration: 1600,
          essential: true,
        });
      },
      focusAlbum: (lng, lat) => {
        const current = mapRef.current;
        if (!current) return;
        current.flyTo({
          center: [lng, lat],
          zoom: Math.max(current.getZoom(), 6.4),
          padding: {
            top: 0,
            bottom: 0,
            left: 0,
            right: drawerInsetRef.current,
          },
          duration: 1700,
          essential: true,
        });
      },
      clearPadding: () => {
        mapRef.current?.easeTo({
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          duration: 500,
        });
      },
      getZoom: () => mapRef.current?.getZoom() ?? initialZoom,
      getCenter: () => {
        const center = mapRef.current?.getCenter();
        return { lng: center?.lng ?? 58, lat: center?.lat ?? 27 };
      },
    };
    onReady?.(handle);

    map.on("style.load", () => {
      try {
        map.setProjection({ type: "globe" });
      } catch {
        /* engine without globe support — 2D fallback still works */
      }
      applyStyleMode(map, styleModeRef.current);
      setReady(true);
      onLoaded?.();
    });

    map.addControl(
      new maplibregl.NavigationControl({
        showCompass: false,
        visualizePitch: false,
      }),
      "top-right",
    );
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left",
    );

    const updateVisibility = () => {
      const current = mapRef.current;
      if (!current) return;
      const zoom = current.getZoom();
      const center = current.getCenter();
      const cap = visibleCap(zoom);
      const canvas = current.getCanvas().getBoundingClientRect();
      markersRef.current.forEach(({ el, lat, lng }) => {
        const angle = haversineDegrees(
          { lat: center.lat, lng: center.lng },
          { lat, lng },
        );
        // Globe angular cap + real screen projection: at high zoom the
        // horizon cap is generous, so off-screen markers must also fade.
        let outside = false;
        try {
          const point = current.project([lng, lat]);
          outside =
            point.x < -140 ||
            point.x > canvas.width + 40 ||
            point.y < -140 ||
            point.y > canvas.height + 80;
          if (el.dataset.marker === "album") {
            el.classList.toggle(
              "globe-album-marker--flip",
              point.x > canvas.width * 0.62,
            );
          }
        } catch {
          outside = false;
        }
        const hidden = angle > cap || outside;
        el.style.opacity = hidden ? "0" : "1";
        el.style.pointerEvents = hidden ? "none" : "auto";
      });
    };

    let raf = 0;
    const onMove = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        updateVisibility();
      });
    };
    const onSettled = () => {
      updateVisibility();
      const center = map.getCenter();
      onViewRef.current?.({
        zoom: map.getZoom(),
        lng: center.lng,
        lat: center.lat,
      });
    };

    map.on("move", onMove);
    map.on("moveend", onSettled);
    map.on("load", onSettled);

    const slowTimer = window.setTimeout(() => {
      if (!map.isStyleLoaded()) setSlow(true);
    }, 11000);

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);

    return () => {
      window.clearTimeout(slowTimer);
      cancelAnimationFrame(raf);
      observer.disconnect();
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (mapRef.current) applyStyleMode(mapRef.current, styleMode);
  }, [styleMode]);

  /* Auto-rotate — pauses on any pointer interaction, resumes after 2.4 s. */
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !autoRotate) return;
    let paused = false;
    let resumeTimer = 0;
    const pause = () => {
      paused = true;
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        paused = false;
      }, 2400);
    };
    const events = ["mousedown", "touchstart", "wheel", "dragstart"] as const;
    events.forEach((event) => map.on(event, pause));

    const timer = window.setInterval(() => {
      if (paused || document.visibilityState === "hidden") return;
      const center = map.getCenter();
      const lng = center.lng + 0.055 > 180 ? center.lng + 0.055 - 360 : center.lng + 0.055;
      map.setCenter([lng, center.lat]);
    }, 80);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(resumeTimer);
      events.forEach((event) => map.off(event, pause));
    };
  }, [autoRotate]);

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach(({ marker }) => marker.remove());
    markersRef.current = [];

    markers.forEach((marker) => {
      const element =
        marker.kind === "cluster"
          ? makeClusterElement(marker)
          : makeAlbumElement(marker.bucket);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        if (marker.kind === "cluster") {
          onClusterRef.current?.(marker);
          const targetZoom = Math.max(
            marker.expansionZoom,
            5.4,
            Math.min(7.4, map.getZoom() + 2.4),
          );
          map.flyTo({
            center: [marker.lng, marker.lat],
            zoom: targetZoom,
            duration: 1700,
            essential: true,
          });
        } else {
          onAlbumRef.current(marker.bucket);
        }
      });

      const instance = new maplibregl.Marker({
        element,
        anchor: "bottom",
      })
        .setLngLat([marker.lng, marker.lat])
        .addTo(map);

      markersRef.current.push({
        marker: instance,
        el: element,
        lat: marker.lat,
        lng: marker.lng,
      });
    });

    // Nearby districts (e.g. Göreme and Uçhisar, or the two Kyoto wards)
    // would otherwise stack on top of each other at high zoom. Nudge close
    // covers apart vertically while keeping the geographic anchor.
    const albumEntries = markersRef.current.filter(
      ({ el }) => el.dataset.marker === "album",
    );
    const groups: typeof albumEntries[] = [];
    for (const entry of albumEntries) {
      const group = groups.find(
        (candidate) =>
          haversineDegrees(
            { lat: candidate[0]!.lat, lng: candidate[0]!.lng },
            { lat: entry.lat, lng: entry.lng },
          ) < 0.16,
      );
      if (group) group.push(entry);
      else groups.push([entry]);
    }
    for (const group of groups) {
      if (group.length < 2) continue;
      group.forEach((entry, index) => {
        if (!index) return;
        entry.marker.setOffset([0, -58 * index]);
        entry.el.dataset.stack = String(index);
      });
    }

    const center = map.getCenter();
    const cap = visibleCap(map.getZoom());
    const canvas = map.getCanvas().getBoundingClientRect();
    markersRef.current.forEach(({ el, lat, lng }) => {
      const angle = haversineDegrees(
        { lat: center.lat, lng: center.lng },
        { lat, lng },
      );
      let outside = false;
      try {
        const point = map.project([lng, lat]);
        outside =
          point.x < -140 ||
          point.x > canvas.width + 40 ||
          point.y < -140 ||
          point.y > canvas.height + 80;
        if (el.dataset.marker === "album") {
          el.classList.toggle(
            "globe-album-marker--flip",
            point.x > canvas.width * 0.62,
          );
        }
      } catch {
        outside = false;
      }
      const hidden = angle > cap || outside;
      el.style.opacity = hidden ? "0" : "1";
      el.style.pointerEvents = hidden ? "none" : "auto";
    });
  }, [markers]);

  return (
    <div
      className={cn(
        "globe-canvas absolute inset-0",
        styleMode === "polar" ? "globe-canvas--polar" : "globe-canvas--satellite",
      )}
      data-style={styleMode}
      data-auto-rotate={autoRotate ? "on" : "off"}
    >
      <div ref={containerRef} className="h-full w-full" />
      <div className="globe-canvas__stars" aria-hidden="true" />
      <div className="globe-canvas__vignette" aria-hidden="true" />
      <div className="globe-canvas__grain" aria-hidden="true" />
      {!ready ? (
        <div className="pointer-events-none absolute inset-0 z-[3] grid place-items-center bg-[#030708]">
          <div className="text-center">
            <div className="relative mx-auto h-14 w-14">
              <span className="absolute inset-0 animate-ping rounded-full border border-white/15" />
              <span className="absolute inset-2 rounded-full border border-white/20" />
              <span className="absolute inset-[20px] rounded-full bg-[#e07a5f]" />
            </div>
            <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.24em] text-white/45">
              Assembling the globe
            </p>
            {slow ? (
              <p className="mt-2 max-w-[230px] text-[9px] leading-relaxed text-white/30">
                卫星瓦片连接较慢，正在使用本地 NASA Blue Marble 兜底。
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
