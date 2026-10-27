import { z } from "zod";

/**
 * Free, key-less FX source used by the briefing generator.
 *
 * `/api/fx` already powers the live widget with the same provider; this
 * helper is the server-side calibration step so a freshly generated dossier
 * stores today's real rate instead of the model's estimate.
 */
const FX_URL = "https://open.er-api.com/v6/latest/CNY";
const CACHE_TTL_MS = 60 * 60_000;
const STALE_TTL_MS = 24 * 60 * 60_000;

const ErApiSchema = z.object({
  result: z.string(),
  rates: z.record(z.number()),
  time_last_update_unix: z.number().optional(),
});

export type CnyRateTable = {
  rates: Record<string, number>;
  updatedAt: string;
  fetchedAt: number;
};

let cache: CnyRateTable | null = null;

export async function getCnyRates(): Promise<CnyRateTable | null> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) return cache;

  try {
    const response = await fetch(FX_URL, {
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`FX HTTP ${response.status}`);
    const parsed = ErApiSchema.parse(await response.json());
    if (parsed.result !== "success") throw new Error("FX provider error");
    const value: CnyRateTable = {
      rates: parsed.rates,
      updatedAt: new Date(
        (parsed.time_last_update_unix ?? Date.now() / 1000) * 1000,
      ).toISOString(),
      fetchedAt: Date.now(),
    };
    cache = value;
    return value;
  } catch (error) {
    console.warn("[briefing] live FX unavailable, keeping model estimate", error);
    if (cache && Date.now() - cache.fetchedAt < STALE_TTL_MS) return cache;
    return null;
  }
}

export type CurrencyCalibration = {
  /** 1 unit of the local currency in CNY. */
  rateToCny: number;
  /** Units of the local currency per 1 CNY. */
  unitsPerCny: number;
  updatedAt: string;
};

export function calibrateRate(
  table: CnyRateTable | null,
  currencyCode: string,
): CurrencyCalibration | null {
  if (!table) return null;
  const unitsPerCny = table.rates[currencyCode.toUpperCase()];
  if (
    typeof unitsPerCny !== "number" ||
    !Number.isFinite(unitsPerCny) ||
    unitsPerCny <= 0
  ) {
    return null;
  }
  return {
    rateToCny: 1 / unitsPerCny,
    unitsPerCny,
    updatedAt: table.updatedAt,
  };
}
