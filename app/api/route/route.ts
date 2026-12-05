import { NextRequest } from "next/server";
import { z } from "zod";
import {
  RouteRequestSchema,
  RouteResultSchema,
  type Coordinates,
  type RouteResult,
} from "@/types/schema";
import { estimateMinutes, roadDistanceKm, routeStats } from "@/lib/geo";
import { handleError, fail, ok } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const OSRM_ENDPOINT = "https://router.project-osrm.org/route/v1/driving";

const OsrmResponseSchema = z.object({
  code: z.string(),
  routes: z
    .array(
      z.object({
        distance: z.number().nonnegative(),
        duration: z.number().nonnegative(),
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
        }),
        legs: z
          .array(
            z.object({
              distance: z.number().nonnegative(),
              duration: z.number().nonnegative(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});

type CacheEntry = { expires: number; value: RouteResult };
const cache = new Map<string, CacheEntry>();
/** Warm serverless instances are long-lived; keep the map bounded. */
const CACHE_LIMIT = 200;

function rememberRoute(key: string, entry: CacheEntry) {
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
}

function fallbackRoute(points: Coordinates[], notice: string): RouteResult {
  const stats = routeStats(points);
  return RouteResultSchema.parse({
    distanceKm: Number(stats.distanceKm.toFixed(1)),
    durationMin: estimateMinutes(stats.distanceKm),
    geometry: {
      type: "LineString",
      coordinates: points.map((point) => [point.lng, point.lat]),
    },
    legs: points.slice(1).map((point, index) => {
      const previous = points[index]!;
      const km = roadDistanceKm(previous, point);
      return {
        fromIndex: index,
        toIndex: index + 1,
        distanceKm: Number(km.toFixed(1)),
        durationMin: estimateMinutes(km),
        source: "haversine" as const,
      };
    }),
    source: "haversine",
    notice,
  });
}

export async function POST(request: NextRequest) {
  try {
    const payload = RouteRequestSchema.parse(await request.json());
    // Full precision: rounding to 4 decimals (~11 m) let nearby-but-distinct
    // stops reuse the wrong geometry.
    const key = payload.points.map((point) => `${point.lng},${point.lat}`).join(";");
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return ok(hit.value);

    const coords = payload.points
      .map((point) => `${point.lng},${point.lat}`)
      .join(";");
    const url = `${OSRM_ENDPOINT}/${coords}?overview=full&geometries=geojson&steps=false`;

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "MeridianTravelWorkbench/0.1 (local MVP)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(2500),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);
      const parsed = OsrmResponseSchema.parse(await response.json());
      const route = parsed.routes?.[0];
      if (parsed.code !== "Ok" || !route) throw new Error("OSRM no route");

      const value = RouteResultSchema.parse({
        distanceKm: Number((route.distance / 1000).toFixed(1)),
        durationMin: Math.max(1, Math.round(route.duration / 60)),
        geometry: route.geometry,
        legs:
          route.legs?.length === payload.points.length - 1
            ? route.legs.map((leg, index) => ({
                fromIndex: index,
                toIndex: index + 1,
                distanceKm: Number((leg.distance / 1000).toFixed(1)),
                durationMin: Math.max(1, Math.round(leg.duration / 60)),
                source: "osrm" as const,
              }))
            : undefined,
        source: "osrm",
      });
      rememberRoute(key, { expires: Date.now() + 10 * 60_000, value });
      return ok(value);
    } catch {
      const value = fallbackRoute(
        payload.points,
        "实时路由暂不可用，已按球面距离 × 1.3 曲折系数估算。",
      );
      rememberRoute(key, { expires: Date.now() + 60_000, value });
      return ok(value);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return fail("路线坐标不合法", 422, error.flatten());
    }
    return handleError(error);
  }
}

export function GET() {
  return fail("请使用 POST 提交路线坐标", 405);
}
