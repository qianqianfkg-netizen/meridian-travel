"use client";

import * as React from "react";
import {
  Camera,
  Check,
  ImageIcon,
  Images,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { CoverPreference, Trip } from "@/types/schema";
import {
  compressImageToDataUrl,
  coverFallback,
  destinationWallpapers,
  firstTripImage,
  galleryImages,
  resolveCover,
} from "@/lib/cover";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SafeImage } from "@/components/ui/safe-image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type CoverMode = CoverPreference["mode"];

export function CoverImagePickerModal({
  trip,
  open,
  onOpenChange,
  onApply,
  saving = false,
}: {
  trip: Trip | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (cover: CoverPreference) => void | Promise<void>;
  saving?: boolean;
}) {
  const gallery = trip ? galleryImages(trip) : [];
  const wallpapers = trip ? destinationWallpapers(trip) : [];
  const [tab, setTab] = React.useState<"gallery" | "wallpaper" | "upload">("gallery");
  const [mode, setMode] = React.useState<CoverMode>("first");
  const [image, setImage] = React.useState<string | null>(null);
  const [label, setLabel] = React.useState<string>("首日首景");
  const [credit, setCredit] = React.useState<string | undefined>(undefined);
  const [uploading, setUploading] = React.useState(false);
  const [dragOver, setDragOver] = React.useState(false);
  const uploadRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open || !trip) return;
    setMode(trip.cover.mode);
    setImage(
      trip.cover.image ??
        (trip.cover.mode === "first" ? firstTripImage(trip) ?? null : null),
    );
    setLabel(trip.cover.label ?? "首日首景");
    setCredit(trip.cover.credit);
    setTab(
      trip.cover.mode === "upload"
        ? "upload"
        : trip.cover.mode === "wallpaper"
          ? "wallpaper"
          : gallery.length
            ? "gallery"
            : "wallpaper",
    );
  }, [open, trip, gallery.length]);

  if (!trip) return null;

  const fallback = coverFallback[trip.countryCode ?? "JP"] ?? "/art/globe-cover.svg";
  const preview =
    mode === "first"
      ? firstTripImage(trip) ?? fallback
      : image ?? resolveCover(trip) ?? fallback;

  async function pickUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1600, 0.82);
      if (dataUrl.length > 2_800_000) {
        throw new Error("压缩后仍超过 2.8MB，请换一张更小的图片");
      }
      setImage(dataUrl);
      setMode("upload");
      setLabel("本地上传");
      setCredit(undefined);
      setTab("upload");
      toast.success("图片已在浏览器内压缩");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "封面处理失败");
    } finally {
      setUploading(false);
    }
  }

  function submit() {
    const cover: CoverPreference =
      mode === "first"
        ? { mode: "first", label: "首日首景", image: trip ? firstTripImage(trip) : undefined }
        : { mode, image: image ?? undefined, label, credit };
    void onApply(cover);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="cover-picker"
        className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[940px] flex-col overflow-hidden p-0"
      >
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-[17px]">
            <Camera className="h-4 w-4 text-clay" />
            三合一封面选择器
          </DialogTitle>
          <DialogDescription className="text-[11px]">
            默认首日首景 · 行程内景点图库 · 目的地精选壁纸 · 本地上传（Canvas 压缩）
          </DialogDescription>
        </DialogHeader>

        <div className="thin-scroll grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 py-5 md:grid-cols-[1.05fr_1fr]">
          <div>
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border bg-muted">
              <SafeImage
                src={preview}
                fallback={fallback}
                alt="封面预览"
                width={1000}
                containerClassName="absolute inset-0"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-white/55">
                  Cover preview
                </p>
                <p className="mt-1 text-[14px] font-medium">{trip.title}</p>
                <p className="mt-0.5 text-[9px] text-white/60">
                  {label || "首日首景"} · {trip.destination}
                </p>
              </div>
              <Badge variant="dark" className="absolute left-3 top-3 font-mono text-[8px]">
                {mode === "first"
                  ? "首日首景"
                  : mode === "gallery"
                    ? "行程图库"
                    : mode === "wallpaper"
                      ? "精选壁纸"
                      : "本地上传"}
              </Badge>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="cover-first"
                onClick={() => {
                  setMode("first");
                  setLabel("首日首景");
                  setImage(firstTripImage(trip) ?? null);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] transition-colors",
                  mode === "first"
                    ? "border-clay/40 bg-clay/[0.05] text-clay"
                    : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                {mode === "first" ? <Check className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                使用首日首景（默认）
              </button>
              <span className="font-mono text-[8px] text-muted-foreground/55">
                {gallery.length} 张行程图片 · {wallpapers.length} 张主题壁纸
              </span>
            </div>
          </div>

          <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="gallery" data-testid="cover-tab-gallery" className="gap-1.5 text-[10px]">
                <Images className="h-3 w-3" /> 行程内景点图库
              </TabsTrigger>
              <TabsTrigger value="wallpaper" data-testid="cover-tab-wallpaper" className="gap-1.5 text-[10px]">
                <ImageIcon className="h-3 w-3" /> 目的地精选壁纸
              </TabsTrigger>
              <TabsTrigger value="upload" data-testid="cover-tab-upload" className="gap-1.5 text-[10px]">
                <Upload className="h-3 w-3" /> 上传本地图片
              </TabsTrigger>
            </TabsList>

            <TabsContent value="gallery" className="mt-3">
              {gallery.length ? (
                <div className="thin-scroll grid max-h-[320px] grid-cols-3 gap-1.5 overflow-y-auto pr-1">
                  {gallery.map((src, index) => (
                    <button
                      key={`${src}-${index}`}
                      type="button"
                      data-testid={`cover-gallery-item-${index}`}
                      data-cover-image={src}
                      onClick={() => {
                        setMode("gallery");
                        setImage(src);
                        setLabel("行程内景点图库");
                        setCredit(undefined);
                      }}
                      className={cn(
                        "relative aspect-square overflow-hidden rounded-lg border-2 transition-all",
                        mode === "gallery" && image === src
                          ? "border-clay"
                          : "border-transparent hover:border-border",
                      )}
                    >
                      <SafeImage
                        src={src}
                        fallback={fallback}
                        alt={`行程图片 ${index + 1}`}
                        width={300}
                        containerClassName="absolute inset-0"
                      />
                      {mode === "gallery" && image === src ? (
                        <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-clay text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[10px] text-muted-foreground">
                  行程中还没有景点图片；试试右侧的目的地壁纸。
                </p>
              )}
            </TabsContent>

            <TabsContent value="wallpaper" className="mt-3">
              <div className="thin-scroll grid max-h-[320px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {wallpapers.map((wallpaper, index) => (
                  <button
                    key={wallpaper.id}
                    type="button"
                    data-testid={`cover-wallpaper-item-${index}`}
                    data-cover-image={wallpaper.image}
                    data-cover-label={wallpaper.label}
                    onClick={() => {
                      setMode("wallpaper");
                      setImage(wallpaper.image);
                      setLabel(wallpaper.label);
                      setCredit(wallpaper.credit);
                    }}
                    className={cn(
                      "relative aspect-[16/10] overflow-hidden rounded-lg border-2 text-left transition-all",
                      mode === "wallpaper" && image === wallpaper.image
                        ? "border-clay"
                        : "border-transparent hover:border-border",
                    )}
                  >
                    <SafeImage
                      src={wallpaper.image}
                      fallback={fallback}
                      alt={wallpaper.label}
                      width={500}
                      containerClassName="absolute inset-0"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 px-2 py-1.5 text-white">
                      <span className="block truncate text-[9.5px] font-medium">
                        {wallpaper.label}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[7px] text-white/55">
                        {wallpaper.credit}
                      </span>
                    </span>
                    {mode === "wallpaper" && image === wallpaper.image ? (
                      <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-clay text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="upload" className="mt-3">
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  void pickUpload(event.dataTransfer.files[0]);
                }}
                className={cn(
                  "rounded-xl border border-dashed p-5 text-center transition-colors",
                  dragOver ? "border-clay bg-clay/[0.04]" : "border-border bg-muted/20",
                )}
              >
                <span className="mx-auto grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground">
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                </span>
                <p className="mt-3 text-[11px] font-medium">
                  {uploading ? "正在压缩图片…" : "拖入或选择本地图片"}
                </p>
                <p className="mt-1 text-[9px] text-muted-foreground">
                  JPG / PNG / WebP · 最长边 1600px · 不上传第三方图床
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3 h-7 text-[10px]"
                  loading={uploading}
                  onClick={() => uploadRef.current?.click()}
                >
                  选择图片
                </Button>
                <input
                  ref={uploadRef}
                  data-testid="cover-upload-input"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => void pickUpload(event.target.files?.[0])}
                />
                {image && mode === "upload" ? (
                  <div className="mt-3 flex items-center justify-center gap-1 font-mono text-[8px] text-moss">
                    <Check className="h-2.5 w-2.5" />
                    已压缩并选中
                    <button
                      type="button"
                      onClick={() => setImage(null)}
                      className="ml-1 text-muted-foreground hover:text-foreground"
                      aria-label="清除上传"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-3">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            variant="clay"
            size="sm"
            loading={saving}
            data-testid="cover-save"
            onClick={submit}
            className="gap-1.5"
          >
            <Check className="h-3.5 w-3.5" />
            保存封面
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
