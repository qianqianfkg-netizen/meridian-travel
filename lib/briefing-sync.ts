"use client";

import { CountryBriefingResponseSchema } from "@/types/ai";
import { normaliseCountryKey } from "@/lib/briefings";
import { useTripStore } from "@/store/useTripStore";

/**
 * Fire-and-forget dossier completion for multi-country trips.
 *
 * The trip builder navigates to `/studio` immediately. Countries that are not
 * already in the local Dossiers store are fetched here; the result is merged
 * into `useTripStore` without stealing the reader's active country. Every
 * promise is intentionally detached from React so route changes cannot cancel
 * the work.
 */
const inFlight = new Set<string>();

function keyOf(value: string) {
  return normaliseCountryKey(value);
}

function findExisting(name: string) {
  const needle = keyOf(name);
  if (!needle) return undefined;
  return useTripStore.getState().briefings.find(
    (briefing) =>
      keyOf(briefing.countryName) === needle ||
      keyOf(briefing.countryCode) === needle ||
      (briefing.nameEn ? keyOf(briefing.nameEn) === needle : false),
  );
}

export function syncDossierCountries(countryNames: readonly string[]) {
  for (const raw of countryNames) {
    const name = raw.trim();
    if (!name) continue;

    const existing = findExisting(name);
    if (existing) {
      useTripStore.getState().ensureDossierCountry(existing.countryName);
      continue;
    }

    const key = keyOf(name);
    if (!key || inFlight.has(key)) continue;
    inFlight.add(key);

    // Show the country immediately in the Dossiers bar while the dossier is
    // being generated; it is removed again if generation fails.
    useTripStore.getState().ensureDossierCountry(name);

    void fetch("/api/briefing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countryName: name }),
      credentials: "same-origin",
    })
      .then(async (response) => {
        const raw = (await response.json().catch(() => null)) as unknown;
        if (!response.ok) {
          const message =
            raw && typeof raw === "object" && "error" in raw
              ? String((raw as { error?: unknown }).error ?? "生成失败")
              : "生成失败";
          throw new Error(message);
        }
        return CountryBriefingResponseSchema.parse(raw);
      })
      .then((parsed) => {
        const state = useTripStore.getState();
        // If the user removed the pending Dossiers pill while the request was
        // in flight, respect that decision and do not resurrect it.
        const stillWanted = state.dossierCountries.some(
          (country) => keyOf(country) === key,
        );
        if (!stillWanted) return;
        const canonical = parsed.briefing.countryName;
        state.addBriefing(parsed.briefing, { activate: false });
        state.ensureDossierCountry(canonical);
        // If the user typed a code or alias, drop the temporary placeholder.
        if (keyOf(canonical) !== key) {
          useTripStore.getState().removeDossierCountry(name);
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("meridian:dossier-ready", {
              detail: {
                countryName: canonical,
                countryCode: parsed.briefing.countryCode,
                source: parsed.source,
              },
            }),
          );
        }
      })
      .catch((error) => {
        console.warn(`[briefing] background dossier failed: ${name}`, error);
        if (!findExisting(name)) {
          useTripStore.getState().removeDossierCountry(name);
        }
      })
      .finally(() => {
        inFlight.delete(key);
      });
  }
}
