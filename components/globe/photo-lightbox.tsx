"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  HardDrive,
  Images,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import type { PhotoRecord } from "@/types/schema";
import {
  formatCoordinates,
  formatDateTime,
  formatFileSize,
} from "@/lib/globe/format";
import { cn } from "@/lib/utils";

type Props = {
  photos: PhotoRecord[];
  index: number;
  originals: Record<string, File>;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  resolveDisplay: (photo: PhotoRecord) => string | undefined;
  resolveThumb: (photo: PhotoRecord) => string | undefined;
};

export function PhotoLightbox({
  photos,
  index,
  originals,
  onIndexChange,
  onClose,
  resolveDisplay,
  resolveThumb,
}: Props) {
  const photo = photos[index];
  const [originalUrl, setOriginalUrl] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (!photo) return;
    const file = originals[photo.id];
    if (!file) {
      setOriginalUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [originals, photo]);

  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        onIndexChange((index + 1) % photos.length);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndexChange((index - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [index, onClose, onIndexChange, photos.length]);

  if (!photo) return null;
  const src = originalUrl ?? resolveDisplay(photo) ?? resolveThumb(photo);
  const isOriginal = Boolean(originalUrl);
  const region = [photo.country, photo.city, photo.district ?? photo.admin]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#020605]/96 text-white backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label={`照片大图 ${photo.fileName}`}
      data-testid="photo-lightbox"
      data-index={index}
      data-filename={photo.fileName}
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between border-b border-white/8 px-4 py-3 sm:px-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-white/40">
            <Images className="h-3.5 w-3.5" />
            {index + 1} / {photos.length}
          </span>
          <span className="hidden h-3 w-px bg-white/10 sm:block" />
          <span className="hidden max-w-[320px] truncate font-mono text-[8px] uppercase tracking-[0.12em] text-white/30 sm:block">
            {photo.fileName}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#9ab7a8]/25 bg-[#9ab7a8]/10 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-[#b9d5c8]">
            <ShieldCheck className="h-2.5 w-2.5" />
            {isOriginal
              ? "原图画质 · 仅本机会话"
              : photo.demo
                ? "本地生成示例 · 无服务器"
                : "本地高清缩略图 · IndexedDB"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/60 transition-colors hover:bg-white/5 hover:text-white"
          aria-label="关闭大图"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
          className="absolute left-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/35 text-white/60 backdrop-blur transition-colors hover:text-white sm:left-5"
          aria-label="上一张照片"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photo.id}
            src={src}
            alt={photo.fileName}
            className={cn(
              "max-h-full max-w-full rounded-lg object-contain shadow-2xl",
              "animate-fade-in",
            )}
          />
        ) : (
          <div className="grid h-64 w-full max-w-[480px] place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-[10px] text-white/35">
            该会话没有可用的缩略图
          </div>
        )}
        <button
          type="button"
          onClick={() => onIndexChange((index + 1) % photos.length)}
          className="absolute right-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/35 text-white/60 backdrop-blur transition-colors hover:text-white sm:right-5"
          aria-label="下一张照片"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div
        className="border-t border-white/8 px-4 py-4 sm:px-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-white/90">
              {photo.place ?? photo.city ?? "未命名地点"}
            </p>
            <p className="mt-1 text-[10px] text-white/45">{region || "未知区域"}</p>
            {photo.placement ? (
              <span
                className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#e8b478]/30 bg-[#e8b478]/10 px-2 py-0.5 font-mono text-[7.5px] tracking-[0.04em] text-[#e8b478]"
                data-testid="photo-placement-badge"
              >
                <MapPin className="h-2.5 w-2.5" />
                {photo.placement === "auto-day"
                  ? "同日时间簇自动落位"
                  : photo.placement === "time-cluster"
                    ? "按时间簇批量指定城市"
                    : "手动指定地点落位"}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-[8px] uppercase tracking-[0.08em] text-white/35 sm:grid-cols-3">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="h-3 w-3 text-[#e07a5f]" />
              <span className="normal-case tracking-normal text-white/60">
                {formatDateTime(photo.takenAt)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3 w-3 text-[#e07a5f]" />
              <span className="normal-case tracking-normal text-white/60">
                {formatCoordinates(photo.lat, photo.lng)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3 w-3 text-[#e07a5f]" />
              <span className="normal-case tracking-normal text-white/60">
                {photo.demo
                  ? photo.width && photo.height
                    ? `示例帧 · ${photo.width}×${photo.height}`
                    : "示例帧"
                  : `${formatFileSize(photo.fileSize)}${
                      photo.width && photo.height
                        ? ` · ${photo.width}×${photo.height}`
                        : ""
                    }`}
              </span>
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-2.5 font-mono text-[7.5px] uppercase tracking-[0.14em] text-white/22">
          <span className="truncate normal-case tracking-normal text-white/35">
            {photo.fileName}
          </span>
          <span className="flex items-center gap-3">
            <span>{photo.camera ?? "EXIF"}</span>
            <span className="text-white/15">← → 切换 · ESC 关闭</span>
          </span>
        </div>
      </div>
    </div>
  );
}
