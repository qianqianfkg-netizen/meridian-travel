"use client";

import * as React from "react";
import {
  ArrowDownUp,
  CalendarDays,
  Images,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AlbumBucket } from "@/types/globe";
import type { PhotoRecord } from "@/types/schema";
import {
  formatDateRange,
  formatDateTime,
  formatFileSize,
} from "@/lib/globe/format";
import { cn } from "@/lib/utils";

type Props = {
  bucket: AlbumBucket | null;
  open: boolean;
  onClose: () => void;
  resolveThumb: (photo: PhotoRecord) => string | undefined;
  onPhotoOpen: (photo: PhotoRecord, ordered: PhotoRecord[]) => void;
  onRename?: (bucket: AlbumBucket) => void;
};

type SortDirection = "asc" | "desc";

/** Bound the initial DOM for a 3000-photo album; load the rest on demand. */
const PAGE_SIZE = 120;

export function AlbumDrawer({
  bucket,
  open,
  onClose,
  resolveThumb,
  onPhotoOpen,
  onRename,
}: Props) {
  const [sort, setSort] = React.useState<SortDirection>("asc");
  const [activePlace, setActivePlace] = React.useState<string>("全部");
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

  React.useEffect(() => {
    setSort("asc");
    setActivePlace("全部");
    setVisibleCount(PAGE_SIZE);
  }, [bucket?.id]);

  React.useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activePlace, sort]);

  React.useEffect(() => {
    if (!bucket) return;
    if (activePlace !== "全部" && !bucket.places.includes(activePlace)) {
      setActivePlace("全部");
    }
  }, [activePlace, bucket]);

  const ordered = React.useMemo(() => {
    if (!bucket) return [];
    const filtered =
      activePlace === "全部"
        ? bucket.photos
        : bucket.photos.filter((photo) => photo.place === activePlace);
    return [...filtered].sort((a, b) => {
      const aTime = a.takenAt ? Date.parse(a.takenAt) : 0;
      const bTime = b.takenAt ? Date.parse(b.takenAt) : 0;
      return sort === "asc" ? aTime - bTime : bTime - aTime;
    });
  }, [activePlace, bucket, sort]);

  if (!bucket) return null;
  const visible = ordered.slice(0, visibleCount);

  return (
    <aside
      className={cn(
        "globe-drawer fixed bottom-0 right-0 top-16 z-30 flex w-[440px] max-w-[100vw] flex-col border-l border-white/10 bg-[#06100e]/90 text-white shadow-[-36px_0_100px_-24px_rgba(0,0,0,0.75)] backdrop-blur-2xl transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)]",
        open ? "translate-x-0" : "translate-x-full",
      )}
      aria-hidden={!open}
      aria-label={`${bucket.label} 区域相册`}
      data-testid="album-drawer"
      data-open={open ? "true" : "false"}
      data-bucket={bucket.id}
    >
      {/* hero */}
      <div className="relative h-[132px] shrink-0 overflow-hidden border-b border-white/10">
        {bucket.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bucket.cover}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#06100e] via-[#06100e]/55 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-[#ef9b83]">
              {bucket.country} · {bucket.city}
            </p>
            <h2 className="mt-1 truncate text-[23px] font-semibold leading-tight tracking-[-0.03em] text-white/95">
              {bucket.city}
            </h2>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-white/40">
              {bucket.sublabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onRename ? (
              <button
                type="button"
                onClick={() => onRename(bucket)}
                data-testid="bucket-rename"
                className="rounded-full border border-white/15 bg-black/25 px-2 py-1 font-mono text-[7.5px] text-white/60 backdrop-blur transition-colors hover:bg-white/10 hover:text-white"
                aria-label="修改城市名称"
              >
                改名
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/15 bg-black/25 text-white/60 backdrop-blur transition-colors hover:bg-white/10 hover:text-white"
              aria-label="关闭相册抽屉"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* meta */}
      <div className="shrink-0 border-b border-white/10 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-white/40">
          <span className="inline-flex items-center gap-1.5 text-white/70">
            <Images className="h-3 w-3 text-[#e07a5f]" />
            {bucket.count} 张照片
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3 w-3" />
            {formatDateRange(bucket.dateFrom, bucket.dateTo)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3 w-3" />
            {bucket.lat.toFixed(3)}°, {bucket.lng.toFixed(3)}°
          </span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#9ab7a8]/25 bg-[#9ab7a8]/10 px-2 py-0.5 text-[7px] text-[#b9d5c8]">
            <ShieldCheck className="h-2.5 w-2.5" />
            {bucket.geocodeSource === "demo"
              ? "演示 · 本地生成"
              : "本地 · IndexedDB"}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="thin-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActivePlace("全部")}
              className={cn(
                "shrink-0 rounded-full border px-2.5 py-1 font-mono text-[8px] transition-colors",
                activePlace === "全部"
                  ? "border-[#e07a5f]/60 bg-[#e07a5f]/15 text-[#f4b6a4]"
                  : "border-white/10 bg-white/[0.03] text-white/45 hover:text-white/80",
              )}
            >
              全部 {bucket.count}
            </button>
            {bucket.places.map((place) => {
              const count = bucket.photos.filter(
                (photo) => photo.place === place,
              ).length;
              return (
                <button
                  key={place}
                  type="button"
                  onClick={() => setActivePlace(place)}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-1 text-[9px] transition-colors",
                    activePlace === place
                      ? "border-[#e07a5f]/60 bg-[#e07a5f]/15 text-[#f4b6a4]"
                      : "border-white/10 bg-white/[0.03] text-white/45 hover:text-white/80",
                  )}
                >
                  {place}
                  <span className="ml-1 font-mono text-[7px] text-white/30">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              setSort((current) => (current === "asc" ? "desc" : "asc"))
            }
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-white/50 transition-colors hover:text-white"
            aria-label="切换时间排序"
            title={sort === "asc" ? "时间正序" : "时间倒序"}
          >
            <ArrowDownUp className="h-3 w-3" />
          </button>
        </div>
        <p className="mt-2 font-mono text-[7px] uppercase tracking-[0.14em] text-white/25">
          {sort === "asc" ? "TIME · ASCENDING" : "TIME · DESCENDING"} ·{" "}
          {activePlace === "全部" ? "ALL PLACES" : activePlace}
        </p>
      </div>

      {/* wall */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <div className="grid grid-cols-2 gap-2">
          {visible.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onPhotoOpen(photo, ordered)}
              className={cn(
                "group relative overflow-hidden rounded-lg border border-white/10 bg-white/5 text-left",
                index === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square",
              )}
              data-testid="album-photo"
              data-filename={photo.fileName}
              aria-label={`打开照片 ${photo.fileName}`}
            >
              {resolveThumb(photo) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveThumb(photo)}
                  alt={photo.fileName}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />
              ) : (
                <span className="absolute inset-0 bg-gradient-to-br from-[#1d302b] via-[#101d19] to-[#0a1210]" />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/5 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-2">
                <span className="block truncate text-[9px] font-medium text-white/90">
                  {photo.place ?? photo.fileName}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.08em] text-white/45">
                  {formatDateTime(photo.takenAt)}
                  <span className="text-white/20">·</span>
                  <span className="truncate normal-case tracking-normal text-white/35">
                    {photo.fileName}
                  </span>
                </span>
              </span>
              <span className="absolute right-2 top-2 rounded-full border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[7px] text-white/60 backdrop-blur">
                {photo.fileSize
                  ? formatFileSize(photo.fileSize)
                  : photo.demo
                    ? "DEMO"
                    : "LOCAL"}
              </span>
              {photo.placement ? (
                <span className="absolute left-2 top-2 rounded-full border border-[#e8b478]/30 bg-black/45 px-1.5 py-0.5 font-mono text-[6.5px] tracking-[0.04em] text-[#e8b478] backdrop-blur">
                  {photo.placement === "auto-day"
                    ? "时间簇自动"
                    : photo.placement === "time-cluster"
                      ? "批量指定"
                      : "手动落位"}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {!ordered.length ? (
          <p className="py-12 text-center text-[10px] text-white/35">
            这个子地点暂时没有照片。
          </p>
        ) : null}
        {ordered.length > visible.length ? (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="mt-4 w-full rounded-lg border border-white/12 bg-white/[0.03] px-3 py-2.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white/50 transition-colors hover:border-[#e07a5f]/40 hover:text-white"
          >
            加载更多 · 还剩 {ordered.length - visible.length} 张
          </button>
        ) : null}
        <p className="mt-4 px-1 pb-2 text-center font-mono text-[7px] uppercase tracking-[0.15em] text-white/20">
          {bucket.geocodeSource === "demo"
            ? "Demo frames · locally generated · No server"
            : "Local files · EXIF preserved · No server upload"}
        </p>
      </div>
    </aside>
  );
}
