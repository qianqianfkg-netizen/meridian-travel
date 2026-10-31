import { NextResponse } from "next/server";
import { z } from "zod";
import { FxSnapshotSchema, type FxSnapshot } from "@/types/schema";
import { fxFallback } from "@/lib/countries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ErApiSchema = z.object({
  result: z.string(),
  base_code: z.string(),
  rates: z.record(z.number()),
  time_last_update_unix: z.number().optional(),
});

type Cache = { value: FxSnapshot; expires: number };
let cache: Cache | null = null;

function snapshot(): FxSnapshot {
  return FxSnapshotSchema.parse({
    base: "CNY",
    rates: fxFallback,
    updatedAt: new Date().toISOString(),
    source: "snapshot",
  });
}

export async function GET() {
  if (cache && cache.expires > Date.now()) {
    return NextResponse.json(cache.value, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const response = await fetch("https://open.er-api.com/v6/latest/CNY", {
      signal: AbortSignal.timeout(3800),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`FX HTTP ${response.status}`);
    const parsed = ErApiSchema.parse(await response.json());
    if (parsed.result !== "success") throw new Error("FX provider error");

    const value = FxSnapshotSchema.parse({
      base: "CNY",
      rates: { ...fxFallback, ...parsed.rates },
      updatedAt: new Date(
        (parsed.time_last_update_unix ?? Date.now() / 1000) * 1000,
      ).toISOString(),
      source: "live",
    });
    cache = { value, expires: Date.now() + 60 * 60_000 };
    return NextResponse.json(value, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    const value = snapshot();
    cache = { value, expires: Date.now() + 5 * 60_000 };
    return NextResponse.json(value, {
      headers: { "Cache-Control": "no-store" },
    });
  }
}
