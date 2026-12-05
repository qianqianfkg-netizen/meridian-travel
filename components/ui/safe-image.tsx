"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { optimizedImage } from "@/lib/images";

/**
 * Image with a multi-tier fallback ladder:
 *   primary src → `fallbacks[]` (Wikimedia retry / curated Unsplash pool) →
 *   `fallback` underlay (local SVG art / gradient).
 * A broken CDN can never leave a browser broken-image icon.
 */
export function SafeImage({
  src,
  fallback,
  fallbacks,
  alt,
  className,
  containerClassName,
  loading = "lazy",
  width,
}: {
  src?: string;
  fallback?: string;
  /** Ordered retries used when the primary image fails to load. */
  fallbacks?: string[];
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: "lazy" | "eager";
  width?: number;
}) {
  const candidates = React.useMemo(() => {
    const list: string[] = [];
    const primary = optimizedImage(src, width);
    if (primary) list.push(primary);
    for (const entry of fallbacks ?? []) {
      const resolved = optimizedImage(entry, width);
      if (resolved && !list.includes(resolved)) list.push(resolved);
    }
    if (!list.length && fallback) list.push(fallback);
    return list;
  }, [src, width, fallbacks, fallback]);

  const [attempt, setAttempt] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const [visible, setVisible] = React.useState(loading === "eager");
  const containerRef = React.useRef<HTMLSpanElement>(null);
  const loadedRef = React.useRef(false);
  const candidatesRef = React.useRef(candidates);
  candidatesRef.current = candidates;

  React.useEffect(() => {
    setAttempt(0);
    setFailed(false);
  }, [src]);

  const current = failed ? undefined : candidates[attempt];

  const advance = React.useCallback(() => {
    setAttempt((previous) => {
      const next = previous + 1;
      if (next >= candidatesRef.current.length) {
        setFailed(true);
        return previous;
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (loading === "eager") return;
    const element = containerRef.current;
    if (!element || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading, visible]);

  // Hanging CDNs never fire onError; advance the ladder after 2.5s once visible.
  React.useEffect(() => {
    loadedRef.current = false;
    if (!current || !visible) return;
    const timer = window.setTimeout(() => {
      if (!loadedRef.current) advance();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [current, advance, visible]);

  return (
    <span
      ref={containerRef}
      className={cn(
        "relative block overflow-hidden bg-muted",
        containerClassName,
      )}
    >
      {fallback ? (
        <img
          src={fallback}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />
      ) : (
        <span className="absolute inset-0 bg-gradient-to-br from-muted via-secondary to-accent" />
      )}
      {current ? (
        <img
          key={current}
          src={current}
          data-safe-image-attempt={attempt}
          data-safe-image-total={candidates.length}
          alt={alt}
          loading={visible ? loading : "lazy"}
          decoding="async"
          onLoad={() => {
            loadedRef.current = true;
          }}
          onError={advance}
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full object-cover",
            className,
          )}
        />
      ) : null}
    </span>
  );
}
