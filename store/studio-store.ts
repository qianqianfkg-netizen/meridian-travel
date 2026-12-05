"use client";

import { create } from "zustand";
import {
  type GeoEntity,
  type HotelStay,
  type ItineraryItem,
  type ItineraryItemKind,
  type TransportTicket,
  type Trip,
} from "@/types/schema";
import type { DestinationAtom } from "@/types/atom";
import { atomToGeoEntity } from "@/lib/atoms/atom-utils";
import { addDaysIso, countDays } from "@/lib/date";
import { clamp, uid } from "@/lib/utils";
import type { DayLegs, DayRouteBundle, DriveLeg } from "@/lib/routing";
import { previousHotelForDay, tonightHotelForDay } from "@/lib/routing";
import type { RouteResult } from "@/types/schema";

function minutesOf(time: string) {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function timeOf(minutes: number) {
  const value = clamp(minutes, 0, 23 * 60 + 59);
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(
    value % 60,
  ).padStart(2, "0")}`;
}

function kindForEntity(entity: GeoEntity): ItineraryItemKind {
  if (entity.category === "hotel") return "hotel";
  if (entity.category === "restaurant" || entity.category === "cafe") {
    return "meal";
  }
  if (entity.category === "transit") return "transport";
  return "activity";
}

function nextTime(items: ItineraryItem[], fallback = "10:00") {
  const latest = [...items]
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
    .at(-1);
  if (!latest) return fallback;
  const start = minutesOf(latest.startTime);
  const duration =
    latest.durationMin ??
    (latest.endTime
      ? Math.max(
          30,
          minutesOf(latest.endTime) - minutesOf(latest.startTime),
        )
      : 60);
  return timeOf(start + duration + 30);
}

/**
 * Find a daytime slot that does not collide with existing items. Imported
 * atoms should land around 10:00 / 12:00, not at 23:59 after a late flight.
 */
function findFreeStart(
  items: ItineraryItem[],
  durationMin: number,
  preferred: string,
) {
  const busy = items
    .map((item) => {
      const start = minutesOf(item.startTime);
      const end = item.endTime
        ? minutesOf(item.endTime)
        : start + (item.durationMin ?? 60);
      return [start, Math.max(start + 15, end)] as const;
    })
    .sort((a, b) => a[0] - b[0]);
  let cursor = minutesOf(preferred);
  const limit = 21 * 60;
  while (cursor + durationMin <= limit) {
    const conflict = busy.find(
      ([start, end]) => cursor < end + 15 && cursor + durationMin > start,
    );
    if (!conflict) return timeOf(cursor);
    cursor = Math.ceil((conflict[1] + 15) / 15) * 15;
  }
  return nextTime(items, preferred);
}

function sortItems(items: ItineraryItem[]) {
  return [...items].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime),
  );
}

function renumber(items: ItineraryItem[]) {
  // Preserve the caller's array order. `moveItem` deliberately reorders the
  // array first; sorting again here would resurrect the old sortOrder.
  return items.map((item, index) => ({
    ...item,
    sortOrder: (index + 1) * 10,
  }));
}

function insertByTime(items: ItineraryItem[], item: ItineraryItem) {
  const ordered = sortItems(items);
  const index = ordered.findIndex(
    (entry) => entry.startTime.localeCompare(item.startTime) > 0,
  );
  const insertAt = index === -1 ? ordered.length : index;
  const next = [...ordered];
  next.splice(insertAt, 0, item);
  return next.map((entry, position) => ({
    ...entry,
    sortOrder: (position + 1) * 10,
  }));
}

export type HotelInput = {
  name: string;
  nameEn?: string;
  address?: string;
  lat?: number;
  lng?: number;
  city?: string;
  country?: string;
  confirmation?: string;
  room?: string;
  breakfast?: boolean;
  source?: "library" | "nominatim" | "manual";
  /** Default one night. `checkOutDay` may be supplied for「连住至」. */
  checkOutDay?: number;
};

type StudioState = {
  trip: Trip;
  selectedDay: number;
  activeEntityId: string | null;
  activeItemId: string | null;
  hoveredItemId: string | null;
  focusItemId: string | null;
  detailItemId: string | null;
  dayLegs: Record<number, DayLegs>;
  dayRoutes: Record<number, RouteResult | null>;
  routing: boolean;
  dirty: boolean;
  saving: boolean;
  editRevision: number;
  savedRevision: number;
  setTrip: (trip: Trip) => void;
  setSelectedDay: (day: number) => void;
  selectEntity: (id: string | null) => void;
  selectItem: (id: string | null) => void;
  setHoveredItem: (id: string | null) => void;
  focusItem: (id: string | null) => void;
  clearFocus: () => void;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  renameTrip: (title: string, subtitle?: string) => void;
  updateTripMeta: (
    patch: Partial<
      Pick<
        Trip,
        "title" | "subtitle" | "destination" | "country" | "status" | "cover"
      >
    >,
  ) => void;
  updateTripDates: (
    startDate: string,
    endDate: string,
    options?: { confirmed?: boolean },
  ) => boolean | { blocked: true; affectedItems: number; affectedNotes: number };
  undoTripDates: (snapshot: Trip) => void;
  setCover: (cover: Trip["cover"]) => void;
  addEntity: (entityId: string, dayIndex?: number) => void;
  addEntities: (entities: GeoEntity[]) => number;
  importAtoms: (
    atoms: DestinationAtom[],
    dayIndex?: number,
  ) => { entities: number; items: number; day: number };
  addTicket: (ticket: TransportTicket, dayIndex?: number) => void;
  moveItem: (itemId: string, toDay: number, targetIndex?: number) => void;
  removeItem: (itemId: string) => void;
  updateItem: (itemId: string, patch: Partial<ItineraryItem>) => void;
  setHotelForDay: (day: number, hotel: HotelInput) => string | null;
  setHotelCheckout: (itemId: string, checkOutDay: number) => void;
  setHotelNights: (itemId: string, nights: number) => void;
  applyRouting: (bundles: DayRouteBundle[], loading?: boolean) => void;
  setRouting: (routing: boolean) => void;
  extendTrip: () => void;
  markSaving: (saving: boolean) => void;
  markSaved: (trip: Trip, tripId: string, revision: number) => boolean;
};

const placeholderTrip: Trip = {
  schemaVersion: 1,
  id: "pending",
  title: "加载中",
  subtitle: "",
  destination: "",
  country: "",
  timeZone: "Asia/Shanghai",
  currency: "CNY",
  startDate: "2026-01-01",
  endDate: "2026-01-01",
  status: "draft",
  cover: { mode: "first" },
  days: [{ index: 0, date: "2026-01-01" }],
  entities: [],
  items: [],
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
};

export const useStudioStore = create<StudioState>((set, get) => ({
  trip: placeholderTrip,
  selectedDay: 0,
  activeEntityId: null,
  activeItemId: null,
  hoveredItemId: null,
  focusItemId: null,
  detailItemId: null,
  dayLegs: {},
  dayRoutes: {},
  routing: false,
  dirty: false,
  saving: false,
  editRevision: 0,
  savedRevision: 0,

  setTrip: (trip) =>
    set({
      trip,
      selectedDay: clamp(get().selectedDay, 0, trip.days.length - 1),
      activeEntityId: null,
      activeItemId: null,
      hoveredItemId: null,
      focusItemId: null,
      detailItemId: null,
      dayLegs: {},
      dayRoutes: {},
      dirty: false,
      editRevision: 0,
      savedRevision: 0,
    }),

  setSelectedDay: (day) =>
    set((state) => ({
      selectedDay: clamp(day, 0, state.trip.days.length - 1),
      activeItemId: null,
    })),

  selectEntity: (id) => set({ activeEntityId: id }),
  selectItem: (id) => set({ activeItemId: id }),
  setHoveredItem: (id) => set({ hoveredItemId: id }),
  focusItem: (id) => set({ focusItemId: id, activeItemId: id }),
  clearFocus: () => set({ focusItemId: null }),
  openDetail: (id) => set({ detailItemId: id, activeItemId: id }),
  closeDetail: () => set({ detailItemId: null }),

  renameTrip: (title, subtitle) =>
    set((state) => ({
      trip: {
        ...state.trip,
        title: title || state.trip.title,
        subtitle: subtitle ?? state.trip.subtitle,
      },
      dirty: true,
      editRevision: get().editRevision + 1,
    })),

  updateTripMeta: (patch) =>
    set((state) => ({
      trip: { ...state.trip, ...patch },
      dirty: true,
      editRevision: get().editRevision + 1,
    })),

  updateTripDates: (startDate, endDate, options) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return false;
    if (startDate > endDate) return false;
    const state = get();
    const count = Math.max(1, countDays(startDate, endDate));
    const affectedItems = state.trip.items.filter(
      (item) => item.dayIndex >= count,
    ).length;
    const affectedNotes = state.trip.days
      .slice(count)
      .filter((day) => day.note?.trim()).length;
    if (!options?.confirmed && (affectedItems > 0 || affectedNotes > 0)) {
      return { blocked: true, affectedItems, affectedNotes };
    }
    const days = Array.from({ length: count }, (_, index) => {
      const previous = state.trip.days[index];
      return {
        index,
        date: addDaysIso(startDate, index),
        title: previous?.title,
        note: previous?.note,
      };
    });
    const items = state.trip.items
      .filter((item) => item.dayIndex < count)
      .map((item) => {
        if (item.kind !== "hotel" || !item.hotelStay) return item;
        const checkInDay = Math.min(item.hotelStay.checkInDay, count - 1);
        const checkOutDay = Math.max(
          checkInDay + 1,
          Math.min(item.hotelStay.checkOutDay, count),
        );
        return {
          ...item,
          dayIndex: Math.min(item.dayIndex, count - 1),
          hotelStay: { ...item.hotelStay, checkInDay, checkOutDay },
        };
      });
    set({
      trip: {
        ...state.trip,
        startDate,
        endDate,
        days,
        items,
      },
      selectedDay: clamp(state.selectedDay, 0, count - 1),
      dayLegs: {},
      dayRoutes: {},
      dirty: true,
      editRevision: get().editRevision + 1,
    });
    return true;
  },

  undoTripDates: (snapshot) =>
    set((state) => ({
      trip: snapshot,
      selectedDay: clamp(state.selectedDay, 0, snapshot.days.length - 1),
      dayLegs: {},
      dayRoutes: {},
      dirty: true,
      editRevision: state.editRevision + 1,
    })),

  setCover: (cover) =>
    set((state) => ({
      trip: { ...state.trip, cover },
      dirty: true,
      editRevision: get().editRevision + 1,
    })),

  addEntity: (entityId, dayIndex) => {
    const state = get();
    const entity = state.trip.entities.find((entry) => entry.id === entityId);
    if (!entity) return;
    const day = clamp(dayIndex ?? state.selectedDay, 0, state.trip.days.length - 1);
    const dayItems = state.trip.items.filter((item) => item.dayIndex === day);
    if (
      dayItems.some(
        (item) => item.entityId === entityId && item.kind !== "hotel",
      )
    ) {
      set({ selectedDay: day, activeEntityId: entityId });
      return;
    }

    const kind = kindForEntity(entity);
    const last = state.trip.days.length - 1;
    const hotelStay: HotelStay | undefined =
      kind === "hotel"
        ? {
            checkInDay: day,
            checkOutDay: Math.min(day + 2, last + 1),
            breakfast: true,
          }
        : undefined;

    const item: ItineraryItem = {
      id: uid("item"),
      dayIndex: day,
      startTime:
        kind === "hotel"
          ? "15:00"
          : kind === "meal"
            ? nextTime(dayItems, "12:00")
            : nextTime(dayItems),
      kind,
      title: entity.name,
      subtitle: entity.nameEn,
      entityId: entity.id,
      geo: entity.coordinates,
      image: entity.image,
      note: entity.description,
      durationMin: entity.durationMin,
      hotelStay,
      sortOrder: (dayItems.length + 1) * 10,
    };

    set({
      trip: {
        ...state.trip,
        items: [
          ...state.trip.items.filter((entry) => entry.dayIndex !== day),
          ...insertByTime(dayItems, item),
        ],
      },
      selectedDay: day,
      activeEntityId: entity.id,
      activeItemId: item.id,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  addEntities: (entities) => {
    const state = get();
    const seen = new Set(
      state.trip.entities.map(
        (entity) => `${entity.name.trim().toLowerCase()}|${entity.city}`,
      ),
    );
    const added: GeoEntity[] = [];
    for (const entity of entities) {
      const key = `${entity.name.trim().toLowerCase()}|${entity.city}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const idCollision = state.trip.entities.some((entry) => entry.id === entity.id);
      added.push({
        ...entity,
        id: idCollision ? uid("entity") : entity.id,
        name: entity.name.trim(),
        tags: entity.tags?.filter(Boolean) ?? [],
      });
    }
    if (!added.length) return 0;
    set({
      trip: {
        ...state.trip,
        entities: [...state.trip.entities, ...added],
      },
      activeEntityId: added[0]?.id ?? state.activeEntityId,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
    return added.length;
  },

  importAtoms: (atoms, dayIndex) => {
    const state = get();
    const day = clamp(
      dayIndex ?? state.selectedDay,
      0,
      state.trip.days.length - 1,
    );
    const byKey = new Map(
      state.trip.entities.map((entity) => [
        `${entity.name.trim().toLowerCase()}|${entity.city}`,
        entity,
      ]),
    );
    const dayEntityIds = new Set(
      state.trip.items
        .filter((item) => item.dayIndex === day && item.entityId)
        .map((item) => item.entityId as string),
    );
    const working = itemsForDay(state.trip, day);
    const newEntities: GeoEntity[] = [];
    const importedEntityIds: string[] = [];
    let itemsAdded = 0;

    for (const atom of atoms) {
      const entity = atomToGeoEntity(atom);
      const key = `${entity.name.trim().toLowerCase()}|${entity.city}`;
      let target = byKey.get(key);
      if (!target) {
        target = entity;
        byKey.set(key, target);
        newEntities.push(target);
      }
      // Same place on the same day is a no-op; a different day is allowed.
      if (dayEntityIds.has(target.id)) continue;
      const kind: ItineraryItemKind =
        atom.kind === "restaurant" ? "meal" : "activity";
      const durationMin = target.durationMin ?? (kind === "meal" ? 75 : 90);
      const item: ItineraryItem = {
        id: uid("item"),
        dayIndex: day,
        startTime: findFreeStart(
          working,
          durationMin,
          kind === "meal" ? "12:00" : "10:00",
        ),
        kind,
        title: target.name,
        subtitle: target.nameEn,
        entityId: target.id,
        geo: target.coordinates,
        image: target.image,
        note: target.description,
        durationMin,
        sortOrder: (working.length + 1) * 10,
      };
      const inserted = insertByTime(working, item);
      working.splice(0, working.length, ...inserted);
      dayEntityIds.add(target.id);
      importedEntityIds.push(target.id);
      itemsAdded += 1;
    }

    if (!newEntities.length && !itemsAdded) {
      return { entities: 0, items: 0, day };
    }

    const untouched = state.trip.items.filter((item) => item.dayIndex !== day);
    set({
      trip: {
        ...state.trip,
        entities: [...state.trip.entities, ...newEntities],
        items: [...untouched, ...renumber(working)],
      },
      selectedDay: day,
      activeEntityId: importedEntityIds.at(0) ?? state.activeEntityId,
      activeItemId: sortItems(working).at(-1)?.id ?? state.activeItemId,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
    return { entities: newEntities.length, items: itemsAdded, day };
  },

  addTicket: (ticket, dayIndex) => {
    const state = get();
    const date = ticket.departAt?.slice(0, 10);
    const matched = date
      ? state.trip.days.find((day) => day.date === date)?.index
      : undefined;
    // An explicit target wins; otherwise a ticket date that matches the trip
    // decides the day, and the selected day is the final fallback.
    const day = clamp(
      dayIndex ?? matched ?? state.selectedDay,
      0,
      state.trip.days.length - 1,
    );
    const time = /T(\d{2}:\d{2})/.exec(ticket.departAt ?? "")?.[1] ?? "12:00";
    const dayItems = state.trip.items.filter((item) => item.dayIndex === day);
    const item: ItineraryItem = {
      id: uid("item"),
      dayIndex: day,
      startTime: time,
      kind: "transport",
      title: `${ticket.fromName.split(/[·(（]/)[0]?.trim() ?? ticket.fromName} → ${
        ticket.toName.split(/[·(（]/)[0]?.trim() ?? ticket.toName
      }`,
      subtitle: [ticket.carrier, ticket.code].filter(Boolean).join(" · "),
      ticket,
      note: ticket.seat ? `座位 ${ticket.seat}` : undefined,
      sortOrder: (dayItems.length + 1) * 10,
    };
    set({
      trip: {
        ...state.trip,
        items: [
          ...state.trip.items.filter((entry) => entry.dayIndex !== day),
          ...insertByTime(dayItems, item),
        ],
      },
      selectedDay: day,
      activeItemId: item.id,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  moveItem: (itemId, toDay, targetIndex) => {
    const state = get();
    const item = state.trip.items.find((entry) => entry.id === itemId);
    if (!item) return;
    const day = clamp(toDay, 0, state.trip.days.length - 1);
    const sourceDay = item.dayIndex;
    const remaining = state.trip.items.filter((entry) => entry.id !== itemId);
    const target = sortItems(remaining.filter((entry) => entry.dayIndex === day));
    const index = clamp(targetIndex ?? target.length, 0, target.length);
    target.splice(index, 0, { ...item, dayIndex: day });
    const source = renumber(
      sortItems(
        remaining.filter(
          (entry) => entry.dayIndex === sourceDay && sourceDay !== day,
        ),
      ),
    );
    const untouched = remaining.filter(
      (entry) => entry.dayIndex !== day && entry.dayIndex !== sourceDay,
    );
    set({
      trip: {
        ...state.trip,
        items: [...untouched, ...renumber(target), ...source],
      },
      selectedDay: day,
      activeItemId: itemId,
      activeEntityId: item.entityId ?? state.activeEntityId,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  removeItem: (itemId) => {
    const state = get();
    set({
      trip: {
        ...state.trip,
        items: state.trip.items.filter((item) => item.id !== itemId),
      },
      activeItemId:
        state.activeItemId === itemId ? null : state.activeItemId,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  updateItem: (itemId, patch) => {
    const state = get();
    set({
      trip: {
        ...state.trip,
        items: state.trip.items.map((item) =>
          item.id === itemId ? { ...item, ...patch } : item,
        ),
      },
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  setHotelForDay: (day, hotel) => {
    const state = get();
    const name = hotel.name.trim();
    if (!name) return null;
    const dayCount = state.trip.days.length;
    const target = clamp(day, 0, dayCount - 1);
    const coordinates =
      Number.isFinite(hotel.lat) && Number.isFinite(hotel.lng)
        ? { lat: hotel.lat as number, lng: hotel.lng as number }
        : undefined;
    const checkOutDay = clamp(
      hotel.checkOutDay ?? target + 1,
      target + 1,
      dayCount,
    );
    const existing = state.trip.items.find(
      (item) =>
        item.kind === "hotel" &&
        item.hotelStay &&
        item.hotelStay.checkInDay === target,
    );

    if (existing) {
      const nextCheckOut = Math.max(
        checkOutDay,
        existing.hotelStay?.checkOutDay ?? checkOutDay,
      );
      set({
        trip: {
          ...state.trip,
          items: state.trip.items.map((item) =>
            item.id === existing.id
              ? {
                  ...item,
                  title: name,
                  subtitle: hotel.nameEn ?? item.subtitle,
                  note: hotel.address ?? item.note,
                  geo: coordinates ?? item.geo,
                  hotelStay: {
                    ...item.hotelStay!,
                    checkInDay: target,
                    checkOutDay: nextCheckOut,
                    address: hotel.address ?? item.hotelStay?.address,
                    confirmation:
                      hotel.confirmation ?? item.hotelStay?.confirmation,
                    room: hotel.room ?? item.hotelStay?.room,
                    breakfast: hotel.breakfast ?? item.hotelStay?.breakfast,
                    source: hotel.source ?? item.hotelStay?.source,
                  },
                }
              : item,
          ),
        },
        selectedDay: target,
        dirty: true,
        editRevision: get().editRevision + 1,
      });
      return existing.id;
    }

    const id = uid("item");
    const item: ItineraryItem = {
      id,
      dayIndex: target,
      startTime: "15:00",
      kind: "hotel",
      title: name,
      subtitle: hotel.nameEn,
      entityId: `hotel:${name.toLowerCase()}`,
      geo: coordinates,
      note: hotel.address,
      hotelStay: {
        checkInDay: target,
        checkOutDay,
        address: hotel.address,
        confirmation: hotel.confirmation,
        room: hotel.room,
        breakfast: hotel.breakfast ?? true,
        source: hotel.source ?? "manual",
      },
      sortOrder: (state.trip.items.filter((entry) => entry.dayIndex === target).length + 1) * 10,
    };

    const items = state.trip.items.map((entry) => {
      if (entry.kind !== "hotel" || !entry.hotelStay) return entry;
      // A new hotel checks in this morning: any previous stay that would
      // otherwise cover tonight checks out now.
      if (
        entry.hotelStay.checkInDay < target &&
        entry.hotelStay.checkOutDay > target
      ) {
        return {
          ...entry,
          hotelStay: { ...entry.hotelStay, checkOutDay: target },
        };
      }
      return entry;
    });

    set({
      trip: { ...state.trip, items: [...items, item] },
      selectedDay: target,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
    return id;
  },

  setHotelCheckout: (itemId, checkOutDay) => {
    const state = get();
    const item = state.trip.items.find((entry) => entry.id === itemId);
    if (!item?.hotelStay) return;
    const dayCount = state.trip.days.length;
    const next = clamp(checkOutDay, item.hotelStay.checkInDay + 1, dayCount);
    set({
      trip: {
        ...state.trip,
        items: state.trip.items.map((entry) =>
          entry.id === itemId
            ? {
                ...entry,
                hotelStay: { ...entry.hotelStay!, checkOutDay: next },
              }
            : entry,
        ),
      },
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  setHotelNights: (itemId, nights) => {
    const state = get();
    const item = state.trip.items.find((entry) => entry.id === itemId);
    if (!item?.hotelStay) return;
    const stay = item.hotelStay;
    set({
      trip: {
        ...state.trip,
        items: state.trip.items.map((entry) =>
          entry.id === itemId
            ? {
                ...entry,
                hotelStay: {
                  ...stay,
                  checkInDay: item.hotelStay!.checkInDay,
                  checkOutDay: Math.min(
                    item.hotelStay!.checkInDay + clamp(nights, 1, 30),
                    state.trip.days.length,
                  ),
                },
              }
            : entry,
        ),
      },
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  applyRouting: (bundles, loading) => {
    const state = get();
    if (!bundles.length) {
      set({ dayLegs: {}, dayRoutes: {}, routing: loading ?? false });
      return;
    }
    const patchById = new Map<
      string,
      Partial<Pick<
        ItineraryItem,
        | "driveMinutesToNext"
        | "driveDistanceKmToNext"
        | "driveSourceToNext"
        | "driveMinutesFromPrev"
        | "driveDistanceKmFromPrev"
        | "driveSourceFromPrev"
      >>
    >();
    // Nodes belong to exactly one day, so merging patches is safe.
    // The routing module already produced per-day legs; derive item patches
    // here without importing the heavier helpers.
    for (const bundle of bundles) {
      const day = bundle.day;
      const { itemsToNext, hotelPrevToFirst, lastToHotelNext } = bundle.legs;
      const dayItems = state.trip.items.filter((item) => item.dayIndex === day);
      const nodes = dayItems
        .filter((item) => item.kind !== "hotel" && item.geo)
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime),
        );
      const apply = (itemId: string, patch: Partial<ItineraryItem>) => {
        const existing = patchById.get(itemId) ?? {};
        patchById.set(itemId, { ...existing, ...patch });
      };
      nodes.forEach((item, index) => {
        const next = itemsToNext[item.id];
        apply(item.id, {
          driveMinutesToNext: next?.minutes,
          driveDistanceKmToNext: next?.distanceKm,
          driveSourceToNext: next?.source,
        });
        const previousDrive =
          index === 0
            ? hotelPrevToFirst
            : itemsToNext[nodes[index - 1]!.id];
        apply(item.id, {
          driveMinutesFromPrev: previousDrive?.minutes,
          driveDistanceKmFromPrev: previousDrive?.distanceKm,
          driveSourceFromPrev: previousDrive?.source,
        });
      });
      const tonight = tonightHotelForDay(state.trip, day);
      if (tonight && tonight.dayIndex === day && lastToHotelNext) {
        apply(tonight.id, {
          driveMinutesFromPrev: lastToHotelNext.minutes,
          driveDistanceKmFromPrev: lastToHotelNext.distanceKm,
          driveSourceFromPrev: lastToHotelNext.source,
        });
      }
    }

    let changed = false;
    const items = state.trip.items.map((item) => {
      const patch = patchById.get(item.id);
      if (!patch) return item;
      const same = Object.entries(patch).every(
        ([key, value]) =>
          item[key as keyof ItineraryItem] === value,
      );
      if (same) return item;
      changed = true;
      return { ...item, ...patch };
    });
    const dayLegs: Record<number, DayLegs> = { ...state.dayLegs };
    const dayRoutes: Record<number, RouteResult | null> = { ...state.dayRoutes };
    for (const bundle of bundles) {
      dayLegs[bundle.day] = bundle.legs;
      dayRoutes[bundle.day] = bundle.route;
    }
    set({
      trip: changed ? { ...state.trip, items } : state.trip,
      dayLegs,
      dayRoutes,
      routing: loading ?? false,
    });
  },

  setRouting: (routing) => set({ routing }),

  extendTrip: () => {
    const state = get();
    const last = state.trip.days.at(-1);
    if (!last) return;
    const date = addDaysIso(last.date, 1);
    const dayCount = countDays(state.trip.startDate, date);
    set({
      trip: {
        ...state.trip,
        endDate: date,
        days: [...state.trip.days, { index: dayCount - 1, date }],
      },
      selectedDay: dayCount - 1,
      dirty: true,
      editRevision: get().editRevision + 1,
    });
  },

  markSaving: (saving) => set({ saving }),
  markSaved: (trip, tripId, revision) => {
    const state = get();
    if (
      state.trip.id !== tripId ||
      state.savedRevision >= revision ||
      state.editRevision !== revision
    ) {
      return false;
    }
    set({ trip, dirty: false, saving: false, savedRevision: revision });
    return true;
  },
}));

export function itemsForDay(trip: Trip, day: number) {
  return sortItems(trip.items.filter((item) => item.dayIndex === day));
}

export function inheritedHotel(trip: Trip, day: number) {
  return previousHotelForDay(trip, day);
}

export function tonightHotel(trip: Trip, day: number) {
  return tonightHotelForDay(trip, day);
}

export type { DriveLeg };
