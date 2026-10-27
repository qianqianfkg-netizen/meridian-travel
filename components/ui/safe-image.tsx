"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { optimizedImage } from "@/lib/images";

export function SafeImage({
  src,
  fallback,
  alt,
  className,
  containerClassName,
  loading = "lazy",
  width,
}: {
  src?: string;
  fallback?: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: "lazy" | "eager";
  width?: number;
}) {
  const [failed, setFailed] = React.useState(false);
  const showFallback = Boolean(fallback);
  const displaySrc = optimizedImage(src, width);

  return (
    <span
      className={cn(
        "relative block overflow-hidden bg-muted",
        containerClassName,
      )}
    >
      {showFallback ? (
        <img
          src={fallback}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />
      ) : (
        <span className="absolute inset-0 bg-gradient-to-br from-muted via-secondary to-accent" />
      )}
      {displaySrc && !failed ? (
        <img
          src={displaySrc}
          alt={alt}
          loading={loading}
          onError={() => setFailed(true)}
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full object-cover",
            className,
          )}
        />
      ) : null}
    </span>
  );
}
