"use client";

import * as React from "react";
import { useStudioStore } from "@/store/studio-store";
import { computeTripRoutes, routeSignature } from "@/lib/routing";

/**
 * Recompute every day's driving legs whenever the itinerary topology changes
 * (order, cross-day move, hotel check-in/out, date shrink). The signature
 * deliberately ignores cached drive fields, so `applyRouting` never triggers
 * an infinite loop.
 */
export function useTripRouting() {
  const trip = useStudioStore((state) => state.trip);
  const signature = React.useMemo(() => routeSignature(trip), [trip]);
  const applyRouting = useStudioStore((state) => state.applyRouting);
  const setRouting = useStudioStore((state) => state.setRouting);

  React.useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const current = useStudioStore.getState().trip;
      const hasRoute = current.items.some((item) => item.geo);
      if (!hasRoute) {
        applyRouting([], false);
        return;
      }
      setRouting(true);
      void computeTripRoutes(current, { signal: controller.signal })
        .then((bundles) => {
          if (cancelled) return;
          applyRouting(bundles, false);
        })
        .catch(() => {
          if (!cancelled) setRouting(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      // Dragging the timeline retriggers this effect rapidly; drop the
      // superseded route requests instead of letting them all land.
      controller.abort();
    };
  }, [signature, applyRouting, setRouting]);
}
