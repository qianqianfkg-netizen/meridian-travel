"use client";

import * as React from "react";
import { toast } from "sonner";
import { AtomDetailDrawer } from "@/components/studio/atom-detail-drawer";
import { useStudioStore } from "@/store/studio-store";
import { useAtomStore } from "@/store/atom-store";
import { entityToAtom } from "@/lib/atoms/entity-atom";

/**
 * Opens module 3's dossier drawer from a timeline card or a map popup.
 * The atom is synthesized from the scheduled entity when the original library
 * atom is not loaded, so the drawer always has something meaningful to show.
 */
export function TimelineDetailDrawer() {
  const trip = useStudioStore((state) => state.trip);
  const detailItemId = useStudioStore((state) => state.detailItemId);
  const closeDetail = useStudioStore((state) => state.closeDetail);
  const focusItem = useStudioStore((state) => state.focusItem);
  const updateItem = useStudioStore((state) => state.updateItem);
  const wishlist = useAtomStore((state) => state.wishlist);
  const addAtoms = useAtomStore((state) => state.addAtoms);
  const toggleWishlist = useAtomStore((state) => state.toggleWishlist);

  const item = trip.items.find((entry) => entry.id === detailItemId) ?? null;
  const entity = item
    ? trip.entities.find((entry) => entry.id === item.entityId) ??
      (item.geo
        ? {
            id: item.entityId ?? item.id,
            name: item.title,
            city: trip.destination,
            country: trip.country,
            countryCode: trip.countryCode,
            category:
              item.kind === "meal" ? ("restaurant" as const) : ("attraction" as const),
            coordinates: item.geo,
            description: item.note,
            image: item.image,
            durationMin: item.durationMin,
            tags: [],
            source: "manual" as const,
          }
        : null)
    : null;

  const atom = React.useMemo(
    () => (entity ? entityToAtom(entity, trip.destination) : null),
    [entity, trip.destination],
  );

  if (!item || !atom) return null;

  return (
    <AtomDetailDrawer
      atom={atom}
      days={trip.days.map((day) => ({ index: day.index, date: day.date }))}
      wishlisted={wishlist.includes(atom.id)}
      onClose={closeDetail}
      onToggleWishlist={(value) => {
        addAtoms([value]);
        const added = toggleWishlist(value.id);
        toast.message(added ? "已加入心愿单" : "已移出心愿单", {
          description: value.name,
        });
      }}
      onImport={(_value, dayIndex) => {
        updateItem(item.id, { dayIndex });
        closeDetail();
        focusItem(item.id);
        toast.success(`已移至 Day ${dayIndex + 1}`);
      }}
    />
  );
}
