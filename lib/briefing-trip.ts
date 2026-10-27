import type { Trip } from "@/types/schema";
import { addDaysIso } from "@/lib/date";
import { uid } from "@/lib/utils";

export type SeedHighlight = {
  name: string;
  city?: string;
  countryName: string;
  countryCode?: string;
  imageUrl?: string;
  oneLiner?: string;
  coordinates?: { lat: number; lng: number };
};

export type DestinationSeed = {
  countryName: string;
  countryCode: string;
  timezone: string;
  currencyCode: string;
  summary?: string;
  /** Multi-country scope carried by the trip project. */
  countries?: string[];
  /** Display destination; defaults to the primary country. */
  destination?: string;
  /** Default draft title supplied by the briefing handoff. */
  title?: string;
  /** A single iconic highlight seeded into Day 1 as an attraction. */
  seedHighlights?: SeedHighlight[];
};

/**
 * Build the in-memory draft that `/studio` opens after the briefing handoff.
 * Nothing is persisted here: the user decides when to press 「保存行程」.
 */
export function makeDraftTripFromDestination(seed: DestinationSeed): Trip {
  const now = new Date();
  const startDate = `${now.getFullYear()}-${String(
    now.getMonth() + 1,
  ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const endDate = addDaysIso(startDate, 3);
  const timestamp = now.toISOString();

  const countries =
    seed.countries
      ?.map((country) => country.trim())
      .filter(Boolean)
      .filter((country, index, list) => list.indexOf(country) === index) ?? [];
  const countryName = seed.countryName.trim();
  const destination = seed.destination?.trim() || countryName;
  const title = seed.title?.trim() || `${countryName} · 未命名行程`;

  const seeded = (seed.seedHighlights ?? []).map((highlight, index) => ({
    entity: {
      id: uid("entity"),
      name: highlight.name,
      city: highlight.city ?? countryName,
      country: countryName,
      countryCode: seed.countryCode.toUpperCase(),
      category: "attraction" as const,
      coordinates: highlight.coordinates ?? { lat: 0, lng: 0 },
      description: highlight.oneLiner,
      image: highlight.imageUrl,
      tags: ["风物志种子", "核心地标"],
      source: "manual" as const,
    },
    index,
  }));

  return {
    schemaVersion: 1,
    id: uid("trip"),
    title,
    subtitle: seed.summary
      ? `从风物志出发 · ${seed.summary.slice(0, 28)}`
      : "从风物志出发 · 先排几天，再慢慢加",
    destination,
    country: countryName,
    countries: countries.length > 0 ? countries : [countryName],
    countryCode: seed.countryCode.toUpperCase(),
    timeZone: seed.timezone,
    currency: seed.currencyCode.toUpperCase(),
    startDate,
    endDate,
    status: "draft",
    cover: { mode: "first" },
    days: Array.from({ length: 4 }, (_, index) => ({
      index,
      date: addDaysIso(startDate, index),
    })),
    entities: seeded.map(({ entity }) => entity),
    items: seeded.map(({ entity, index }) => ({
      id: uid("item"),
      dayIndex: 0,
      startTime: `10:${String(index * 15).padStart(2, "0")}`,
      kind: "activity" as const,
      title: entity.name,
      subtitle: entity.city,
      entityId: entity.id,
      geo: entity.coordinates,
      image: entity.image,
      note: entity.description,
      durationMin: 120,
      sortOrder: (index + 1) * 10,
    })),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
