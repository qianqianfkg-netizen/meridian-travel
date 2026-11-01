"use client";

import * as React from "react";
import { Loader2, MapPin, Camera, ChevronDown } from "lucide-react";
import type { PendingRecord } from "@/lib/globe/pending-storage";
import { cn } from "@/lib/utils";

/**
 * Mechanism B — a drawer for GPS-less camera photos. Users can type a city /
 * country and batch-place every pending photo on the globe (stored in IDB).
 */
export function PendingPhotosPanel({
  items,
  resolveThumb,
  locating,
  onLocate,
}: {
  items: PendingRecord[];
  resolveThumb: (item: PendingRecord) => string | undefined;
  locating: boolean;
  onLocate: (query: string) => Promise<boolean>;
}) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  if (!items.length) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locating) return;
    if (query.trim().length < 2) {
      setError("请输入城市或国家名，例如 Sarajevo");
      return;
    }
    setError(null);
    const ok = await onLocate(query.trim());
    if (ok) setQuery("");
  }

  return (
    <div
      className="pointer-events-auto absolute bottom-16 left-3 z-30 w-[320px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-white/12 bg-[#06100e]/88 p-3 shadow-float backdrop-blur-xl sm:bottom-20 sm:left-6"
      data-testid="pending-camera-panel"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 text-left"
      >
        <span className="grid h-6 w-6 place-items-center rounded-full border border-[#e8b478]/35 bg-[#e8b478]/10">
          <Camera className="h-3 w-3 text-[#e8b478]" strokeWidth={1.6} />
        </span>
        <span className="min-w-0 flex-1">
          <p className="font-mono text-[7.5px] uppercase tracking-[0.16em] text-white/40">
            Pending placement
          </p>
          <p className="truncate text-[11px] text-white/85">
            待落位相机照片（{items.length} 张）
          </p>
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 text-white/40 transition-transform",
            !open && "-rotate-90",
          )}
        />
      </button>

      {open ? (
        <>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {items.slice(0, 8).map((item) => {
              const src = resolveThumb(item);
              return (
                <span
                  key={item.fingerprint}
                  className="relative block aspect-square overflow-hidden rounded-md border border-white/8 bg-white/5"
                >
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={src}
                      alt={item.fileName}
                      className="h-full w-full object-cover opacity-85"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center">
                      <Camera className="h-3 w-3 text-white/25" />
                    </span>
                  )}
                </span>
              );
            })}
            {items.length > 8 ? (
              <span className="grid aspect-square place-items-center rounded-md border border-white/8 bg-white/5 font-mono text-[9px] text-white/45">
                +{items.length - 8}
              </span>
            ) : null}
          </div>

          <p className="mt-2 text-[9px] leading-relaxed text-white/45">
            相机直出通常没有 GPS。输入拍摄城市/国家，一键把这些照片落到地球上。
          </p>

          <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
            <span className="relative min-w-0 flex-1">
              <MapPin className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-white/30" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Sarajevo / Serengeti"
                aria-label="输入拍摄城市或国家"
                data-testid="pending-place-input"
                className="h-8 w-full rounded-lg border border-white/12 bg-black/30 pl-7 pr-2 font-mono text-[10px] text-white/85 placeholder:text-white/25 focus:border-[#e07a5f]/50 focus:outline-none"
              />
            </span>
            <button
              type="submit"
              disabled={locating}
              data-testid="pending-place-submit"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#e07a5f]/35 bg-[#e07a5f]/12 px-2.5 text-[10px] text-[#f4b6a4] transition-colors hover:bg-[#e07a5f]/20 disabled:opacity-50"
            >
              {locating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <MapPin className="h-3 w-3" />
              )}
              指定拍摄地
            </button>
          </form>
          {error ? (
            <p className="mt-1.5 text-[9px] text-[#e8b478]">{error}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
