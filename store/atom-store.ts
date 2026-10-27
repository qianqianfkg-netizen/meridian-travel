"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  DestinationAtomSchema,
  type DestinationAtom,
} from "@/types/atom";
import { atomKey } from "@/lib/atoms/atom-utils";

/**
 * Client-side atom library for `/studio`.
 *
 * Kept separate from `studio-store` (which owns the trip + itinerary) so that
 * switching trips never destroys the collected material library. Persisted to
 * localStorage with `skipHydration` to keep SSR deterministic.
 */

export const ATOM_STORAGE_KEY = "meridian:atoms:v1";
export const ATOM_STORAGE_VERSION = 1;

type AtomStoreState = {
  atoms: DestinationAtom[];
  wishlist: string[];
  selected: string[];
  destination: string;
  hydrated: boolean;

  setDestination: (destination: string) => void;
  addAtoms: (
    atoms: DestinationAtom[],
  ) => { added: number; updated: number; total: number };
  removeAtom: (id: string) => void;
  clearAtoms: () => void;
  toggleWishlist: (id: string) => boolean;
  toggleSelected: (id: string) => boolean;
  setSelected: (ids: string[]) => void;
  clearSelection: () => void;
  markHydrated: () => void;
};

function reviveAtoms(raw: unknown): DestinationAtom[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((candidate) => {
    const parsed = DestinationAtomSchema.safeParse(candidate);
    return parsed.success ? [parsed.data] : [];
  });
}

function uniqueById(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

export const useAtomStore = create<AtomStoreState>()(
  persist(
    (set, get) => ({
      atoms: [],
      wishlist: [],
      selected: [],
      destination: "",
      hydrated: false,

      setDestination: (destination) => set({ destination }),

      addAtoms: (incoming) => {
        const parsed = incoming.flatMap((candidate) => {
          const value = DestinationAtomSchema.safeParse(candidate);
          return value.success ? [value.data] : [];
        });
        const current = get().atoms;
        const byKey = new Map(current.map((atom) => [atomKey(atom), atom]));
        let added = 0;
        let updated = 0;
        for (const atom of parsed) {
          const key = atomKey(atom);
          if (byKey.has(key)) {
            byKey.set(key, atom);
            updated += 1;
          } else {
            byKey.set(key, atom);
            added += 1;
          }
        }
        const atoms = Array.from(byKey.values());
        set({ atoms });
        return { added, updated, total: atoms.length };
      },

      removeAtom: (id) =>
        set((state) => ({
          atoms: state.atoms.filter((atom) => atom.id !== id),
          wishlist: state.wishlist.filter((entry) => entry !== id),
          selected: state.selected.filter((entry) => entry !== id),
        })),

      clearAtoms: () => set({ atoms: [], wishlist: [], selected: [] }),

      toggleWishlist: (id) => {
        const state = get();
        const exists = state.wishlist.includes(id);
        set({
          wishlist: exists
            ? state.wishlist.filter((entry) => entry !== id)
            : [...state.wishlist, id],
        });
        return !exists;
      },

      toggleSelected: (id) => {
        const state = get();
        const exists = state.selected.includes(id);
        set({
          selected: exists
            ? state.selected.filter((entry) => entry !== id)
            : [...state.selected, id],
        });
        return !exists;
      },

      setSelected: (ids) => set({ selected: uniqueById(ids) }),
      clearSelection: () => set({ selected: [] }),
      markHydrated: () => {
        if (!get().hydrated) set({ hydrated: true });
      },
    }),
    {
      name: ATOM_STORAGE_KEY,
      version: ATOM_STORAGE_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        atoms: state.atoms,
        wishlist: state.wishlist,
        destination: state.destination,
      }),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<AtomStoreState>;
        const atoms = reviveAtoms(stored.atoms);
        const ids = new Set(atoms.map((atom) => atom.id));
        return {
          ...current,
          atoms,
          wishlist: Array.isArray(stored.wishlist)
            ? uniqueById(stored.wishlist).filter((id) => ids.has(id))
            : [],
          destination:
            typeof stored.destination === "string" ? stored.destination : "",
          selected: [],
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
 * Rehydrate after mount and sync across tabs. Mirrors `bindTripStore` so both
 * stores behave the same in SSR / multi-tab scenarios.
 */
export function bindAtomStore() {
  if (typeof window === "undefined") return () => undefined;
  const rehydrate = () => {
    const result: unknown = useAtomStore.persist.rehydrate();
    if (result && typeof (result as Promise<void>).then === "function") {
      void (result as Promise<void>).then(
        () => useAtomStore.getState().markHydrated(),
        () => useAtomStore.getState().markHydrated(),
      );
    } else {
      window.setTimeout(() => useAtomStore.getState().markHydrated(), 0);
    }
  };
  rehydrate();
  const onStorage = (event: StorageEvent) => {
    if (event.key !== ATOM_STORAGE_KEY) return;
    rehydrate();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

export function selectAttractions(state: AtomStoreState) {
  return state.atoms.filter((atom) => atom.kind === "attraction");
}

export function selectRestaurants(state: AtomStoreState) {
  return state.atoms.filter((atom) => atom.kind === "restaurant");
}

export function selectWishlistAtoms(state: AtomStoreState) {
  const ids = new Set(state.wishlist);
  return state.atoms.filter((atom) => ids.has(atom.id));
}
