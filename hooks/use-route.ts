"use client";

import * as React from "react";
import type { Coordinates, RouteResult } from "@/types/schema";
import { estimateMinutes, routeStats } from "@/lib/geo";

function localFallback(points: Coordinates[]): RouteResult {
  const stats = routeStats(points);
  return {
    distanceKm: Number(stats.distanceKm.toFixed(1)),
    durationMin: estimateMinutes(stats.distanceKm),
    geometry: {
      type: "LineString",
      coordinates: points.map((point) => [point.lng, point.lat]),
    },
    source: "haversine",
    notice: "本地估算：球面距离 × 1.3，按 35km/h 计算。",
  };
}

export function useRoute(points: Coordinates[]) {
  const [route, setRoute] = React.useState<RouteResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const key = points
    .map((point) => `${point.lng.toFixed(5)},${point.lat.toFixed(5)}`)
    .join("|");

  React.useEffect(() => {
    if (points.length < 2) {
      setRoute(null);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    let alive = true;
    setLoading(true);

    fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ points }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("route request failed");
        return (await response.json()) as RouteResult;
      })
      .then((value) => {
        if (!alive) return;
        setRoute(value);
        setError(null);
      })
      .catch(() => {
        if (!alive) return;
        setRoute(localFallback(points));
        setError("路由服务超时，已切换为本地估算。");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { route, loading, error };
}
