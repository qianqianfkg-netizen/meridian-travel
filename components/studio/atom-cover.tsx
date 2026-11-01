"use client";

import * as React from "react";
import type { DestinationAtom } from "@/types/atom";
import { atomCoverDataUri } from "@/lib/atoms/cover";
import { curatedFallbacksFor } from "@/lib/image-fallbacks";
import { visualThemeFor } from "@/lib/atoms/atom-utils";
import { cn } from "@/lib/utils";

/**
 * Cover with a strict degradation ladder:
 *   1. images[0] → images[1] → images[2]
 *   2. a 4.5s timeout if the CDN never answers
 *   3. the in-house SVG art cover (name + city + lat/lng grid + silhouette)
 *
 * There is no code path that renders a browser broken-image icon.
 */
export function AtomCover({
  atom,
  className,
  compact = false,
}: {
  atom: DestinationAtom;
  className?: string;
  compact?: boolean;
}) {
  // Real CDN images first, then the curated Unsplash pool, then SVG art.
  const images = React.useMemo(
    () => [
      ...atom.images.filter(Boolean),
      ...curatedFallbacksFor(`atom:${atom.id}`, 3, 1000),
    ],
    [atom.id, atom.images],
  );
  const [index, setIndex] = React.useState(0);
  const [failed, setFailed] = React.useState(images.length === 0);
  const [loaded, setLoaded] = React.useState(false);
  const loadedRef = React.useRef(false);

  const src = images[index];
  const fallback = React.useMemo(
    () =>
      atomCoverDataUri({
        name: atom.name,
        city: atom.city,
        country: atom.country,
        lat: atom.lat,
        lng: atom.lng,
        kind: atom.kind,
        theme: visualThemeFor(atom),
        compact,
      }),
    [atom, compact],
  );

  React.useEffect(() => {
    setLoaded(false);
    loadedRef.current = false;
    if (!images[index]) {
      setFailed(true);
      return;
    }
    // A dead CDN should not leave a blank card forever.
    const timer = window.setTimeout(() => {
      if (!loadedRef.current) setFailed(true);
    }, 4500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images[index]]);

  const showFallback = failed || !src || !images.length;

  return (
    <span
      className={cn(
        "relative block overflow-hidden bg-muted",
        className,
      )}
      data-cover-state={showFallback ? "fallback" : loaded ? "loaded" : "loading"}
    >
      {showFallback ? (
        <img
          src={fallback}
          alt={`${atom.name} · ${atom.city} 定制艺术封面`}
          data-testid="atom-cover-fallback"
          data-cover-name={atom.name}
          data-cover-coords={`${atom.lat},${atom.lng}`}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <>
          <span className="absolute inset-0 bg-gradient-to-br from-muted via-secondary to-accent" />
          <img
            src={src}
            alt={atom.name}
            loading="lazy"
            onLoad={() => {
              loadedRef.current = true;
              setLoaded(true);
            }}
            onError={() => {
              if (index < images.length - 1) {
                setIndex((current) => current + 1);
              } else {
                setFailed(true);
              }
            }}
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
              loaded ? "opacity-100" : "opacity-0",
            )}
          />
        </>
      )}
    </span>
  );
}
