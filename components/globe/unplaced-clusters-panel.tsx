"use client";

import * as React from "react";
import { Camera, ChevronDown,Loader2, MapPin } from "lucide-react";
import type { UnplacedCluster } from "@/lib/globe/city-clustering";
import { cn } from "@/lib/utils";

/**
 * GPS-less camera photos grouped by shooting day / 6 h gap. One city name
 * pins the whole cluster to the globe; the result is persisted in IndexedDB.
 */
export function UnplacedClustersPanel({
  clusters,
  resolveThumb,
  assigning,
  onAssign,
}: {
  clusters: UnplacedCluster[];
  resolveThumb: (id: string) => string | undefined;
  assigning: string | null;
  onAssign: (cluster: UnplacedCluster, query: string) => Promise<boolean>;
}) {
  const [open, setOpen] = React.useState(true);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!clusters.length) {
      setSelected(null);
      return;
    }
    if (!selected || !clusters.some((cluster) => cluster.id === selected)) {
      setSelected(clusters[0]!.id);
    }
  }, [clusters, selected]);

  if (!clusters.length) return null;
  const active = clusters.find((cluster) => cluster.id === selected) ?? clusters[0]!;
  const count = clusters.reduce((sum, cluster) => sum + cluster.photos.length, 0);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (assigning) return;
    if (query.trim().length < 2) {
      setError("请输入城市名，例如 Moscow / Sarajevo");
      return;
    }
    setError(null);
    const ok = await onAssign(active, query.trim());
    if (ok) setQuery("");
  }

  return (
    <div
      className="pointer-events-auto absolute bottom-16 left-3 z-30 w-[340px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-white/12 bg-[#06100e]/90 p-3 shadow-float backdrop-blur-xl sm:bottom-20 sm:left-6"
      data-testid="unplaced-clusters-panel"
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
            Unplaced time clusters
          </p>
          <p className="truncate text-[11px] text-white/85">
            待指定城市照片（{count} 张 · {clusters.length} 簇）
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
          <div className="mt-2.5 max-h-32 space-y-1 overflow-y-auto thin-scroll pr-1">
            {clusters.map((cluster) => (
              <button
                key={cluster.id}
                type="button"
                onClick={() => setSelected(cluster.id)}
                data-testid="unplaced-cluster"
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
                  cluster.id === active.id
                    ? "border-[#e07a5f]/50 bg-[#e07a5f]/10"
                    : "border-white/8 bg-white/[0.02] hover:bg-white/[0.05]",
                )}
              >
                <span className="flex -space-x-2">
                  {cluster.photos.slice(0, 3).map((photo) => {
                    const src = resolveThumb(photo.fingerprint);
                    return src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={photo.fingerprint}
                        src={src}
                        alt=""
                        className="h-6 w-6 rounded border border-black/40 object-cover"
                      />
                    ) : (
                      <span
                        key={photo.fingerprint}
                        className="grid h-6 w-6 place-items-center rounded border border-white/10 bg-white/5"
                      >
                        <Camera className="h-2.5 w-2.5 text-white/25" />
                      </span>
                    );
                  })}
                </span>
                <span className="min-w-0 flex-1 truncate text-[9px] text-white/75">
                  {cluster.label}
                </span>
              </button>
            ))}
          </div>

          <p className="mt-2 text-[9px] leading-relaxed text-white/45">
            相机直出没有 GPS。选择时间簇 → 输入城市，整簇一键钉到地球并写入 IndexedDB。
          </p>

          <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
            <span className="relative min-w-0 flex-1">
              <MapPin className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-white/30" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Moscow / Sarajevo"
                aria-label="输入拍摄城市"
                data-testid="unplaced-city-input"
                className="h-8 w-full rounded-lg border border-white/12 bg-black/30 pl-7 pr-2 font-mono text-[10px] text-white/85 placeholder:text-white/25 focus:border-[#e07a5f]/50 focus:outline-none"
              />
            </span>
            <button
              type="submit"
              disabled={Boolean(assigning)}
              data-testid="unplaced-city-submit"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#e07a5f]/35 bg-[#e07a5f]/12 px-2.5 text-[10px] text-[#f4b6a4] transition-colors hover:bg-[#e07a5f]/20 disabled:opacity-50"
            >
              {assigning ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <MapPin className="h-3 w-3" />
              )}
              绑定该簇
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
