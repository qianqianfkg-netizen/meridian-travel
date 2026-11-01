"use client";

import * as React from "react";
import { MapPin, Plus, Sparkles } from "lucide-react";
import type { CountryBriefing, IconicHighlight } from "@/types/schema";
import { flagEmoji } from "@/lib/briefings";
import { SafeImage } from "@/components/ui/safe-image";
import { curatedFallbacksFor } from "@/lib/image-fallbacks";
import { cn } from "@/lib/utils";

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightFallback(
  highlight: IconicHighlight,
  code: string,
  accent: string,
) {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#8a6b4f";
  const name = xmlEscape(highlight.name.slice(0, 18));
  const city = xmlEscape((highlight.city ?? "").slice(0, 24));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#16211d"/><stop offset=".55" stop-color="${safeAccent}"/><stop offset="1" stop-color="#0d1210"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <g fill="none" stroke="#f7ead8" stroke-opacity=".18" stroke-width="2">
    <path d="M-20 470 Q120 390 260 450 T540 420 T820 460"/>
    <path d="M-20 420 Q140 340 300 400 T580 370 T820 410"/>
    <path d="M-20 520 Q180 440 360 500 T660 470 T820 510"/>
  </g>
  <path d="M0 430 L120 320 L230 390 L360 280 L500 400 L630 320 L800 420 L800 600 L0 600Z" fill="#0c110f" opacity=".7"/>
  <path d="M330 420 L400 250 L470 420Z" fill="#0a0e0c" opacity=".8"/>
  <g font-family="'Noto Serif SC', serif" fill="#f7ead8">
    <text x="46" y="90" font-size="18" letter-spacing="8" opacity=".5">ICONIC · ${code}</text>
    <text x="46" y="160" font-size="54" font-weight="700">${name}</text>
    <text x="48" y="196" font-size="14" letter-spacing="4" opacity=".55">${city}</text>
  </g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function IconicHighlights({
  briefing,
  onSeed,
}: {
  briefing: CountryBriefing;
  onSeed: (highlight: IconicHighlight) => void;
}) {
  // Single-row "初见山河" gallery: hard cap at four cards.
  const highlights = (briefing.iconicHighlights ?? []).slice(0, 4);

  if (!highlights.length) return null;

  return (
    <section data-testid="iconic-highlights" className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-clay" strokeWidth={1.8} />
            <span className="eyebrow text-clay">
              FIRST GLIMPSE · 初见山河
            </span>
          </div>
          <h2 className="font-display-serif mt-2 text-[24px] font-bold tracking-[-0.03em] md:text-[28px]">
            山河的惊鸿一瞥，与文明的石刻轮廓。
          </h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            一图一语，先看这个国家最美的样子；点右上角 ➕ 可把地标作为种子带入造物台。
          </p>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground/60">
          {highlights.length} Frames · {flagEmoji(briefing.countryCode)}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {highlights.map((highlight, index) => {
          const svgFallback = highlightFallback(
            highlight,
            briefing.countryCode,
            briefing.accent ?? "#8a6b4f",
          );
          // real source → WM retry → curated Unsplash pool → local SVG art
          const fallbacks = [
            ...curatedFallbacksFor(
              `${briefing.id}:${highlight.name}:${index}`,
              3,
              1200,
            ),
            svgFallback,
          ];
          return (
            <article
              key={`${highlight.name}-${index}`}
              data-testid={`iconic-highlight-${index}`}
              className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-border/80 bg-muted"
            >
              <SafeImage
                src={highlight.imageUrl}
                fallback={svgFallback}
                fallbacks={fallbacks}
                alt={`${highlight.name} · ${highlight.city ?? briefing.countryName}`}
                loading="lazy"
                width={1000}
                containerClassName="absolute inset-0"
                className="transition-transform duration-[1.2s] group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/5" />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
                <span className="rounded-full border border-white/15 bg-black/30 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-white/70 backdrop-blur-md">
                  {highlight.city ?? briefing.countryName}
                </span>
                <button
                  type="button"
                  data-testid={`highlight-seed-${index}`}
                  onClick={() => onSeed(highlight)}
                  title={`带着「${highlight.name}」去造物台`}
                  aria-label={`带着${highlight.name}去造物台`}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-white/20 bg-black/35 px-2 text-[9px] text-white/80 backdrop-blur-md transition-colors hover:border-clay/50 hover:bg-clay/25 hover:text-white"
                >
                  <Plus className="h-2.5 w-2.5" />
                  带着它去造物台
                </button>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-4">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-2.5 w-2.5 text-white/50" />
                  <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-white/45">
                    {String(index + 1).padStart(2, "0")} / {briefing.countryCode}
                  </span>
                </div>
                <h3 className="font-display-serif mt-1.5 text-[22px] font-bold leading-tight tracking-wide text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)]">
                  {highlight.name}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-[10.5px] leading-relaxed text-white/70">
                  {highlight.oneLiner}
                </p>
              </div>
              <span
                className={cn(
                  "pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/5 transition-colors",
                  "group-hover:ring-clay/30",
                )}
              />
            </article>
          );
        })}
      </div>
    </section>
  );
}
