"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  CountryBriefingSchema,
  type CountryBriefing,
} from "@/types/schema";
import { archiveBriefings } from "@/lib/briefings";
import type { SeedHighlight } from "@/lib/briefing-trip";
import { briefingExtraFor } from "@/lib/briefing-extras";
import { HIGHLIGHT_COORDS } from "@/lib/briefing-highlight-coords";

/**
 * Persisted travel library for the briefing / studio handoff.
 *
 * This is deliberately independent from `/globe`: the album lives entirely
 * in IndexedDB and never reads this store. It is also independent from the
 * server trip store used by `/journeys`; the handoff only seeds an in-memory
 * draft in the studio, and nothing is written to `.data/trips.json` until the
 * user explicitly saves.
 */
export const TRIP_STORAGE_KEY = "terramind:trips:v1";
export const TRIP_STORAGE_VERSION = 2;

export type TripMode = "single" | "multi";

export type StudioHandoff = {
  destination: string;
  /** Primary country; kept for older Studio call sites and atom scoping. */
  countryName: string;
  countryCode: string;
  timezone: string;
  currencyCode: string;
  summary?: string;
  /** All countries in scope, e.g. ["日本"] or ["柬埔寨", "老挝"]. */
  countries: string[];
  mode: TripMode;
  /** Default draft title, e.g. 「柬埔寨 · 老挝 跨国联游」. */
  title: string;
  /** Optional iconic-highlight seeds for Day 1 of the Studio draft. */
  seedHighlights?: SeedHighlight[];
  source: "briefing" | "manual";
  createdAt: string;
};

/** New multi-country aware handoff payload. */
export type BeginTripFromBriefingInput = {
  primaryCountry: string;
  countries?: string[];
  mode?: TripMode;
  /** Optional metadata override; resolved from briefings when omitted. */
  countryCode?: string;
  timezone?: string;
  currencyCode?: string;
  summary?: string;
  /** Optional explicit title; otherwise derived from mode + destination. */
  title?: string;
  /** Optional iconic-highlight seeds for Day 1 of the Studio draft. */
  seedHighlights?: SeedHighlight[];
};

/**
 * Backward-compatible payload union:
 * - legacy: the whole `CountryBriefing` object (existing Briefing UI);
 * - new: `{ primaryCountry, countries, mode }` from multi-country entry points.
 */
export type BeginTripFromBriefingPayload =
  | CountryBriefing
  | BeginTripFromBriefingInput;

export type TripStoreState = {
  /** Countries the reader has added, archived or AI-generated. */
  briefings: CountryBriefing[];
  activeBriefingId: string | null;
  /**
   * Enabled dossier countries shown in the top Dossiers bar.
   * Kept as a plain name list so it can outlive a briefing document and be
   * appended by background flows (e.g. a new multi-country itinerary).
   */
  dossierCountries: string[];
  /** One-shot Briefing → Studio context. */
  handoff: StudioHandoff | null;
  /** localStorage has been restored; SSR first paint must stay deterministic. */
  hydrated: boolean;

  markHydrated: () => void;
  setActiveBriefing: (id: string) => void;
  /** Ingest a briefing; background sync can avoid stealing the active tab. */
  addBriefing: (
    briefing: CountryBriefing,
    options?: { activate?: boolean },
  ) => CountryBriefing;
  patchBriefing: (id: string, patch: Partial<CountryBriefing>) => CountryBriefing | null;
  removeBriefing: (id: string) => boolean;
  /** Append a country to the Dossiers bar if it is not already there. */
  ensureDossierCountry: (countryName: string) => void;
  /** Remove a placeholder dossier (no briefing document yet). */
  removeDossierCountry: (countryName: string) => boolean;
  beginTripFromBriefing: (
    payload: BeginTripFromBriefingPayload,
  ) => StudioHandoff;
  clearHandoff: () => void;
  resetToArchive: () => void;
};

const FALLBACK_BRIEFINGS = archiveBriefings;

function reviveBriefings(raw: unknown): CountryBriefing[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((candidate) => {
    const parsed = CountryBriefingSchema.safeParse(candidate);
    if (!parsed.success) return [];
    const briefing = parsed.data;
    const extra = briefingExtraFor(briefing.countryCode);
    if (!extra) return [briefing];
    const enriched = CountryBriefingSchema.safeParse({
      ...briefing,
      // Archive dossiers follow the "only >1/3" religion rule; older
      // persisted copies must not keep verbose minority breakdowns.
      religion: briefing.id.startsWith("archive-")
        ? extra.religion
        : briefing.religion ?? extra.religion,
      geography: briefing.geography ?? extra.geography,
      iconicHighlights: (
        briefing.iconicHighlights ?? extra.iconicHighlights
      )?.map((highlight) => ({
        ...highlight,
        coordinates: highlight.coordinates ?? HIGHLIGHT_COORDS[highlight.name],
      })),
      deepDive: {
        ...briefing.deepDive,
        geographyAndEndowment:
          briefing.deepDive.geographyAndEndowment ??
          extra.geographyAndEndowment,
      },
    });
    return enriched.success ? [enriched.data] : [briefing];
  });
}

function initialActiveId(briefings: CountryBriefing[]) {
  return briefings[0]?.id ?? null;
}

/** Trim, drop empties and de-duplicate while keeping caller order. */
function uniqueCountries(
  values: readonly string[] | null | undefined,
): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function countriesFromBriefings(briefings: readonly CountryBriefing[]): string[] {
  return uniqueCountries(briefings.map((briefing) => briefing.countryName));
}

function findBriefingFor(
  countryName: string,
  briefings: readonly CountryBriefing[],
): CountryBriefing | undefined {
  const needle = countryName.trim();
  if (!needle) return undefined;
  const upper = needle.toUpperCase();
  const lower = needle.toLowerCase();
  const match = (briefing: CountryBriefing) =>
    briefing.countryName.trim() === needle ||
    briefing.countryCode.toUpperCase() === upper ||
    briefing.nameEn?.trim().toLowerCase() === lower;

  return briefings.find(match) ?? archiveBriefings.find(match);
}

function isCountryBriefingPayload(
  payload: BeginTripFromBriefingPayload,
): payload is CountryBriefing {
  return (
    !("primaryCountry" in payload) &&
    typeof (payload as CountryBriefing).countryName === "string" &&
    typeof (payload as CountryBriefing).countryCode === "string"
  );
}

/**
 * Build the one-shot handoff for both legacy and new call styles.
 * Pure helper: all metadata lookup is read-only.
 */
function buildHandoff(
  payload: BeginTripFromBriefingPayload,
  briefings: readonly CountryBriefing[],
): StudioHandoff {
  let input: BeginTripFromBriefingInput;
  if (isCountryBriefingPayload(payload)) {
    input = {
      primaryCountry: payload.countryName,
      countries: [payload.countryName],
      mode: "single",
      countryCode: payload.countryCode,
      timezone: payload.timezone,
      currencyCode: payload.currencyCode,
      summary: payload.summary,
    };
  } else {
    input = payload;
  }

  const primary = input.primaryCountry?.trim() ?? "";
  if (!primary) {
    throw new Error("beginTripFromBriefing 需要非空的 primaryCountry");
  }

  const requested = uniqueCountries(input.countries);
  if (!requested.includes(primary)) requested.unshift(primary);

  const requestedMode =
    input.mode ?? (requested.length > 1 ? "multi" : "single");
  const mode: TripMode =
    requestedMode === "multi" && requested.length > 1 ? "multi" : "single";
  const countries = mode === "multi" ? requested : [primary];
  const destination =
    mode === "multi" ? countries.join(" · ") : primary;
  const title =
    input.title?.trim() ||
    (mode === "multi"
      ? `${destination} 跨国联游`
      : `${primary} · 未命名行程`);

  const matched = findBriefingFor(primary, briefings);

  return {
    destination,
    countryName: primary,
    countryCode: (
      input.countryCode?.trim() ||
      matched?.countryCode ||
      "ZZ"
    ).toUpperCase(),
    timezone: input.timezone?.trim() || matched?.timezone || "UTC",
    currencyCode: (
      input.currencyCode?.trim() ||
      matched?.currencyCode ||
      "CNY"
    ).toUpperCase(),
    summary: input.summary ?? matched?.summary,
    countries,
    mode,
    title,
    seedHighlights: input.seedHighlights?.slice(0, 6),
    source: "briefing",
    createdAt: new Date().toISOString(),
  };
}

function normalizeSeedHighlights(raw: unknown): SeedHighlight[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object") return [];
    const value = candidate as Partial<SeedHighlight>;
    if (
      typeof value.name !== "string" ||
      !value.name.trim() ||
      typeof value.countryName !== "string" ||
      !value.countryName.trim()
    ) {
      return [];
    }
    const coordinates =
      value.coordinates &&
      typeof value.coordinates.lat === "number" &&
      typeof value.coordinates.lng === "number"
        ? { lat: value.coordinates.lat, lng: value.coordinates.lng }
        : undefined;
    return [
      {
        name: value.name.trim(),
        city:
          typeof value.city === "string" ? value.city.trim() : undefined,
        countryName: value.countryName.trim(),
        countryCode:
          typeof value.countryCode === "string"
            ? value.countryCode
            : undefined,
        imageUrl:
          typeof value.imageUrl === "string" ? value.imageUrl : undefined,
        oneLiner:
          typeof value.oneLiner === "string" ? value.oneLiner : undefined,
        coordinates,
      },
    ];
  });
  return list.length ? list.slice(0, 6) : undefined;
}

/**
 * v2 handoffs in localStorage predate `countries` / `mode` / `title`.
 * Normalize them on read so a reload never hands the Studio an incomplete
 * object; unknown fields are safely ignored.
 */
function normalizeHandoff(raw: unknown): StudioHandoff | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<StudioHandoff>;

  const countryName =
    typeof value.countryName === "string" ? value.countryName.trim() : "";
  if (!countryName) return null;

  const requested = uniqueCountries(
    Array.isArray(value.countries)
      ? value.countries.filter(
          (country): country is string => typeof country === "string",
        )
      : [],
  );
  if (!requested.includes(countryName)) requested.unshift(countryName);

  // Multi-country mode requires an actual multi-country scope; a stale
  // `mode: "multi"` with one country is repaired to single.
  const mode: TripMode = requested.length > 1 ? "multi" : "single";
  const countries = mode === "multi" ? requested : [countryName];
  const destination =
    typeof value.destination === "string" && value.destination.trim()
      ? value.destination.trim()
      : countries.join(" · ");
  const title =
    typeof value.title === "string" && value.title.trim()
      ? value.title.trim()
      : mode === "multi"
        ? `${destination} 跨国联游`
        : `${countryName} · 未命名行程`;

  return {
    destination,
    countryName,
    countryCode:
      typeof value.countryCode === "string" && value.countryCode
        ? value.countryCode
        : "ZZ",
    timezone:
      typeof value.timezone === "string" && value.timezone
        ? value.timezone
        : "UTC",
    currencyCode:
      typeof value.currencyCode === "string" && value.currencyCode
        ? value.currencyCode
        : "CNY",
    summary: typeof value.summary === "string" ? value.summary : undefined,
    countries,
    mode,
    title,
    seedHighlights: normalizeSeedHighlights(value.seedHighlights),
    source: value.source === "manual" ? "manual" : "briefing",
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : new Date().toISOString(),
  };
}

export const useTripStore = create<TripStoreState>()(
  persist(
    (set, get) => ({
      briefings: FALLBACK_BRIEFINGS,
      activeBriefingId: initialActiveId(FALLBACK_BRIEFINGS),
      dossierCountries: countriesFromBriefings(FALLBACK_BRIEFINGS),
      handoff: null,
      hydrated: false,

      markHydrated() {
        if (!get().hydrated) set({ hydrated: true });
      },

      setActiveBriefing(id) {
        const exists = get().briefings.some((briefing) => briefing.id === id);
        if (exists) set({ activeBriefingId: id });
      },

      addBriefing(input, options) {
        const briefing = CountryBriefingSchema.parse(input);
        const current = get().briefings;
        const index = current.findIndex(
          (item) =>
            item.id === briefing.id ||
            item.countryCode === briefing.countryCode,
        );
        const previousName = index >= 0 ? current[index]?.countryName : null;
        const next =
          index >= 0
            ? current.map((item, position) =>
                position === index ? briefing : item,
              )
            : [briefing, ...current];
        const dossierCountries = uniqueCountries([
          ...get().dossierCountries,
          briefing.countryName,
        ]).filter(
          (country) =>
            country !== previousName ||
            country === briefing.countryName ||
            next.some((item) => item.countryName === country),
        );
        set({
          briefings: next,
          activeBriefingId:
            options?.activate === false
              ? get().activeBriefingId
              : briefing.id,
          dossierCountries,
        });
        return briefing;
      },

      patchBriefing(id, patch) {
        const current = get().briefings;
        const index = current.findIndex((briefing) => briefing.id === id);
        if (index < 0) return null;
        const previous = current[index]!;
        const updated = CountryBriefingSchema.parse({ ...previous, ...patch });
        set({
          briefings: current.map((briefing, position) =>
            position === index ? updated : briefing,
          ),
        });
        return updated;
      },

      removeBriefing(id) {
        const current = get().briefings;
        if (current.length <= 1) return false;
        const index = current.findIndex((briefing) => briefing.id === id);
        if (index < 0) return false;
        const removed = current[index];
        const next = current.filter((briefing) => briefing.id !== id);
        const fallback = next[Math.min(index, next.length - 1)] ?? next[0];
        const remainingNames = new Set(
          next.map((briefing) => briefing.countryName),
        );
        const dossierCountries = get().dossierCountries.filter(
          (country) =>
            country !== removed?.countryName || remainingNames.has(country),
        );
        set({
          briefings: next,
          activeBriefingId:
            get().activeBriefingId === id
              ? fallback?.id ?? null
              : get().activeBriefingId,
          dossierCountries,
        });
        return true;
      },

      ensureDossierCountry(countryName) {
        const desired = countryName?.trim();
        if (!desired) return;

        const current = get().dossierCountries;
        const matched = findBriefingFor(desired, get().briefings);
        const canonical = matched?.countryName.trim() || desired;
        const exists = current.some(
          (country) => country.toLowerCase() === canonical.toLowerCase(),
        );
        if (exists) return;

        set({ dossierCountries: [...current, canonical] });
      },

      removeDossierCountry(countryName) {
        const desired = countryName?.trim().toLowerCase();
        if (!desired) return false;
        const matched = get().briefings.find(
          (briefing) =>
            briefing.countryName.toLowerCase() === desired ||
            briefing.countryCode.toLowerCase() === desired,
        );
        if (matched) return get().removeBriefing(matched.id);

        const next = get().dossierCountries.filter(
          (country) => country.toLowerCase() !== desired,
        );
        if (next.length === get().dossierCountries.length) return false;
        if (next.length === 0) return false;
        set({ dossierCountries: next });
        return true;
      },

      beginTripFromBriefing(payload) {
        const handoff = buildHandoff(payload, get().briefings);
        set({ handoff });
        return handoff;
      },

      clearHandoff() {
        set({ handoff: null });
      },

      resetToArchive() {
        set({
          briefings: FALLBACK_BRIEFINGS,
          activeBriefingId: initialActiveId(FALLBACK_BRIEFINGS),
          dossierCountries: countriesFromBriefings(FALLBACK_BRIEFINGS),
        });
      },
    }),
    {
      name: TRIP_STORAGE_KEY,
      version: TRIP_STORAGE_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        briefings: state.briefings,
        activeBriefingId: state.activeBriefingId,
        dossierCountries: state.dossierCountries,
        handoff: state.handoff,
      }),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<TripStoreState>;
        const briefings = Array.isArray(stored.briefings)
          ? reviveBriefings(stored.briefings)
          : [];
        const merged = briefings.length ? briefings : current.briefings;
        const active =
          merged.find((item) => item.id === stored.activeBriefingId)?.id ??
          initialActiveId(merged);

        const storedDossiers = Array.isArray(stored.dossierCountries)
          ? uniqueCountries(
              stored.dossierCountries.filter(
                (country): country is string => typeof country === "string",
              ),
            )
          : [];
        const dossierCountries = uniqueCountries([
          ...storedDossiers,
          ...countriesFromBriefings(merged),
        ]);

        return {
          ...current,
          ...stored,
          briefings: merged,
          activeBriefingId: active,
          dossierCountries,
          handoff: normalizeHandoff(stored.handoff),
          hydrated: false,
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.markHydrated();
      },
    },
  ),
);

/**
 * Rehydrate after mount (avoids SSR mismatches) and keep other tabs in sync.
 * Returns a cleanup function for the storage listener.
 */
export function bindTripStore() {
  if (typeof window === "undefined") return () => undefined;
  const rehydrate = () => {
    const result: unknown = useTripStore.persist.rehydrate();
    if (result && typeof (result as Promise<void>).then === "function") {
      void (result as Promise<void>).then(
        () => useTripStore.getState().markHydrated(),
        () => useTripStore.getState().markHydrated(),
      );
    } else {
      // Sync localStorage storage: hydration already finished, but the
      // persist callback still runs on the next tick in some versions.
      window.setTimeout(() => useTripStore.getState().markHydrated(), 0);
    }
  };
  rehydrate();
  const onStorage = (event: StorageEvent) => {
    if (event.key !== TRIP_STORAGE_KEY) return;
    rehydrate();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
