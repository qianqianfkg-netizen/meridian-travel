"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Camera,
  Compass,
  Globe2,
  Images,
  MapPin,
  Plane,
  Plus,
  Printer,
  Route,
  Share2,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import type { CoverPreference, Trip } from "@/types/schema";
import {
  coverFallback,
  resolveCover,
} from "@/lib/cover";
import { cn, dateRange, formatNumber, humanDate } from "@/lib/utils";
import {
  LEGACY_STUDIO_TRIP_KEY,
  LOCAL_TRIPS_KEY,
  TRIPS_UPDATED_EVENT,
  emitTripsUpdated,
  mergeTripsWithTombstones,
  readDeleteTombstones,
  readLocalTrips,
  removeLocalTrip,
  saveLocalTrip,
} from "@/lib/trips-local";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { SafeImage } from "@/components/ui/safe-image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CoverImagePickerModal } from "@/components/journeys/cover-image-picker-modal";

type JourneyFilter = "all" | "planning" | "completed";

const PASSIVE_REFRESH_MS = 30_000;

const statusMeta: Record<
  Trip["status"],
  { label: string; variant: "outline" | "moss" | "clay" | "secondary" }
> = {
  draft: { label: "草稿", variant: "outline" },
  planning: { label: "规划中", variant: "outline" },
  upcoming: { label: "即将出发", variant: "moss" },
  active: { label: "在路上", variant: "clay" },
  completed: { label: "已完成", variant: "secondary" },
  memory: { label: "已归档", variant: "secondary" },
};

const filterItems: { id: JourneyFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "planning", label: "规划中" },
  { id: "completed", label: "已完成" },
];

const statusOptions: Array<{ value: Trip["status"]; label: string }> = [
  { value: "planning", label: "规划中" },
  { value: "upcoming", label: "即将出发" },
  { value: "completed", label: "已完成" },
  { value: "memory", label: "已归档" },
];

function matchesFilter(trip: Trip, filter: JourneyFilter) {
  if (filter === "all") return true;
  if (filter === "planning") {
    return (
      trip.status === "planning" ||
      trip.status === "draft" ||
      trip.status === "upcoming" ||
      trip.status === "active"
    );
  }
  return trip.status === "completed" || trip.status === "memory";
}

function counts(trip: Trip) {
  return {
    attractions: trip.items.filter((item) => item.kind === "activity").length,
    restaurants: trip.items.filter((item) => item.kind === "meal").length,
    hotels: trip.items.filter((item) => item.kind === "hotel").length,
    transports: trip.items.filter((item) => item.kind === "transport").length,
  };
}

function JourneyCard({
  trip,
  index,
  onCover,
  onDelete,
  onPreview,
  onStatus,
}: {
  trip: Trip;
  index: number;
  onCover: (trip: Trip) => void;
  onDelete: (trip: Trip) => void;
  onPreview: (trip: Trip) => void;
  onStatus: (trip: Trip, status: Trip["status"]) => void;
}) {
  const cover =
    resolveCover(trip) ?? coverFallback[trip.countryCode ?? "JP"] ?? "/art/globe-cover.svg";
  const status = statusMeta[trip.status];
  const stats = counts(trip);

  return (
    <article
      className="group min-w-0"
      data-testid={`journey-card-${trip.id}`}
      data-trip-id={trip.id}
      data-cover={cover}
      data-status={trip.status}
    >
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-border/80 bg-muted shadow-card">
        <SafeImage
          src={cover}
          fallback={coverFallback[trip.countryCode ?? "JP"]}
          alt={trip.title}
          width={1000}
          loading={index < 3 ? "eager" : "lazy"}
          containerClassName="absolute inset-0"
          className="transition-transform duration-[900ms] ease-out group-hover:scale-[1.035]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-black/15" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3.5">
          <Badge variant={status.variant} className="shadow-sm">
            {status.label}
          </Badge>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onCover(trip);
              }}
              data-testid={`journey-cover-${trip.id}`}
              className="flex h-7 items-center gap-1 rounded-md border border-white/20 bg-black/30 px-2 font-mono text-[8px] uppercase tracking-wider text-white/80 backdrop-blur-md transition-all hover:bg-black/50 hover:text-white"
              title="更换封面"
            >
              <Camera className="h-2.5 w-2.5" />
              更换封面
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDelete(trip);
              }}
              data-testid={`journey-delete-${trip.id}`}
              className="grid h-7 w-7 place-items-center rounded-md border border-white/15 bg-black/25 text-white/70 backdrop-blur-md transition-all hover:bg-black/50 hover:text-white"
              aria-label="删除行程"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-white">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-white/55">
              {String(index + 1).padStart(2, "0")} / {trip.countryCode ?? "TRIP"} · {trip.country}
            </p>
            <p className="mt-1 text-[11px] text-white/75">
              {trip.destination} · {trip.days.length} days
            </p>
          </div>
          <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-white/40">
            {trip.currency} · {trip.timeZone.split("/")[1]?.replace("_", " ")}
          </span>
        </div>
      </div>

      <div className="px-0.5 pt-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-pretty text-[17px] font-semibold leading-snug tracking-[-0.02em]">
              <Link
                href={`/studio?trip=${trip.id}`}
                className="transition-colors hover:text-clay"
                data-testid={`journey-title-${trip.id}`}
              >
                {trip.title}
              </Link>
            </h3>
            <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">
              {trip.subtitle || `${trip.destination}的行程手记`}
            </p>
          </div>
          <Link
            href={`/studio?trip=${trip.id}`}
            data-testid={`journey-load-${trip.id}`}
            className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-all hover:border-foreground/20 hover:bg-card hover:text-foreground"
            aria-label={`载入 ${trip.title} 继续编辑`}
            title="🚀 载入工作台继续编辑"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/70 pt-2.5 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground">
          <span className="flex items-center gap-1">
            <CalendarDays className="h-2.5 w-2.5" />
            {dateRange(trip.startDate, trip.endDate)}
          </span>
          <span className="text-border">/</span>
          <span>{trip.days.length}D</span>
          <span className="text-border">/</span>
          <span className="flex items-center gap-1 text-blue-600/80 dark:text-blue-300/80">
            <Route className="h-2.5 w-2.5" />🏛 {stats.attractions}
          </span>
          <span className="flex items-center gap-1 text-amber-700/80 dark:text-amber-300/80">
            <UtensilsCrossed className="h-2.5 w-2.5" />🍽 {stats.restaurants}
          </span>
          <span className="flex items-center gap-1 text-violet-600/70 dark:text-violet-300/70">
            <BedDouble className="h-2.5 w-2.5" />{stats.hotels}
          </span>
          <span className="ml-auto text-muted-foreground/50">{trip.items.length} nodes</span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <Link
            href={`/studio?trip=${trip.id}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-7 gap-1.5 text-[9.5px]",
            )}
          >
            <Sparkles className="h-3 w-3 text-clay" />
            🚀 载入工作台继续编辑
          </Link>
          <button
            type="button"
            onClick={() => onPreview(trip)}
            data-testid={`journey-preview-${trip.id}`}
            className="flex h-7 items-center gap-1.5 rounded-lg border border-border px-2 text-[9.5px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
          >
            <Images className="h-3 w-3" />
            📖 只读行程单
          </button>
          <select
            value={
              trip.status === "draft" || trip.status === "active"
                ? "planning"
                : trip.status
            }
            onChange={(event) =>
              onStatus(trip, event.target.value as Trip["status"])
            }
            data-testid={`journey-status-${trip.id}`}
            className="h-7 rounded-lg border border-border bg-card px-1.5 font-mono text-[8px] text-muted-foreground outline-none"
            title="切换行程状态"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </article>
  );
}

function JourneyPreviewDialog({
  trip,
  open,
  onOpenChange,
}: {
  trip: Trip | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!trip) return null;
  const cover =
    resolveCover(trip) ?? coverFallback[trip.countryCode ?? "JP"] ?? "/art/globe-cover.svg";
  const stats = counts(trip);
  const days = [...trip.days].sort((a, b) => a.index - b.index);

  async function share() {
    const url = `${window.location.origin}/journeys?preview=${trip!.id}`;
    // Show the link immediately so the share action is never a silent no-op
    // (headless browsers frequently deny the clipboard/share APIs).
    toast.success("行程分享链接", { description: url, duration: 6000 });
    try {
      if (navigator.share) {
        await navigator.share({ title: trip!.title, text: trip!.destination, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      /* the visible toast already carries the URL */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="journey-preview"
        className="flex max-h-[94vh] w-[calc(100%-1.5rem)] max-w-[880px] flex-col overflow-hidden p-0"
      >
        <div className="thin-scroll journey-print-area min-h-0 flex-1 overflow-y-auto">
          <div className="relative h-[210px] overflow-hidden">
            <SafeImage
              src={cover}
              fallback={coverFallback[trip.countryCode ?? "JP"]}
              alt={trip.title}
              width={1400}
              loading="eager"
              containerClassName="absolute inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white">
              <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-white/55">
                Journey dossier · 只读行程单
              </p>
              <h2 className="mt-1.5 text-[27px] font-semibold leading-tight tracking-[-0.03em]">
                {trip.title}
              </h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/70">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {trip.destination} · {trip.country}
                </span>
                <span className="flex items-center gap-1 font-mono">
                  <CalendarDays className="h-3 w-3" />
                  {dateRange(trip.startDate, trip.endDate)} · {trip.days.length} 天
                </span>
                <span className="font-mono">
                  🏛 {stats.attractions} · 🍽 {stats.restaurants} · 🛏 {stats.hotels}
                </span>
              </p>
            </div>
          </div>

          <div className="space-y-4 px-6 py-5">
            {days.map((day) => {
              const items = trip.items
                .filter((item) => item.dayIndex === day.index)
                .sort(
                  (a, b) =>
                    a.sortOrder - b.sortOrder ||
                    a.startTime.localeCompare(b.startTime),
                );
              const hotel = items.find((item) => item.kind === "hotel");
              return (
                <section
                  key={day.date}
                  data-testid={`preview-day-${day.index}`}
                  className="rounded-xl border border-border/70 bg-card/40 p-3.5"
                >
                  <div className="flex items-baseline justify-between border-b border-border/60 pb-2">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-[26px] font-light leading-none tracking-[-0.05em]">
                        {String(day.index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <p className="text-[12px] font-medium">
                          {day.title ?? `Day ${day.index + 1}`}
                        </p>
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                          {humanDate(day.date, {
                            month: "long",
                            day: "numeric",
                            weekday: "long",
                          })}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[8px] text-muted-foreground/55">
                      {items.length} stops
                    </span>
                  </div>

                  {hotel ? (
                    <div className="mt-2 flex items-center gap-2 rounded-lg border border-violet-500/20 bg-violet-500/[0.04] px-2.5 py-1.5">
                      <BedDouble className="h-3 w-3 text-violet-500" />
                      <span className="text-[10px] font-medium">{hotel.title}</span>
                      <span className="ml-auto font-mono text-[7.5px] text-muted-foreground">
                        {hotel.hotelStay
                          ? `D${hotel.hotelStay.checkInDay + 1} → D${hotel.hotelStay.checkOutDay + 1}`
                          : ""}
                      </span>
                    </div>
                  ) : null}

                  <ol className="mt-2 space-y-1.5">
                    {items
                      .filter((item) => item.kind !== "hotel")
                      .map((item) => (
                        <li key={item.id} className="flex items-start gap-2.5">
                          <span className="mt-0.5 w-11 shrink-0 font-mono text-[9px] tabular-nums text-muted-foreground">
                            {item.startTime}
                          </span>
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-clay/60" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[10.5px] font-medium leading-snug">
                              {item.title}
                              {item.ticket?.code ? (
                                <span className="ml-1.5 rounded bg-clay/10 px-1 py-px font-mono text-[8px] text-clay">
                                  {item.ticket.code}
                                </span>
                              ) : null}
                            </p>
                            {item.kind === "transport" && item.ticket ? (
                              <p className="mt-0.5 flex items-center gap-1 font-mono text-[8px] text-muted-foreground">
                                <Plane className="h-2.5 w-2.5" />
                                {item.ticket.fromName} → {item.ticket.toName}
                              </p>
                            ) : item.subtitle ? (
                              <p className="mt-0.5 line-clamp-2 text-[9px] text-muted-foreground">
                                {item.subtitle}
                              </p>
                            ) : null}
                          </div>
                          <span className="mt-0.5 shrink-0 font-mono text-[7.5px] uppercase text-muted-foreground/45">
                            {item.kind === "meal"
                              ? "🍽 餐厅"
                              : item.kind === "transport"
                                ? "交通"
                                : item.kind === "note"
                                  ? "手记"
                                  : "🏛 景点"}
                          </span>
                        </li>
                      ))}
                  </ol>
                </section>
              );
            })}
          </div>
        </div>

        <DialogFooter className="no-print shrink-0 border-t border-border bg-card px-6 py-3">
          <span className="mr-auto hidden font-mono text-[8px] uppercase tracking-wider text-muted-foreground/55 sm:block">
            只读视图 · 可打印 / 分享
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            关闭
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="journey-share"
            onClick={() => void share()}
            className="gap-1.5"
          >
            <Share2 className="h-3.5 w-3.5" />
            分享
          </Button>
          <Button
            type="button"
            variant="clay"
            size="sm"
            data-testid="journey-print"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            打印行程单
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function JourneysClient({
  initialTrips,
  storageMode,
}: {
  initialTrips: Trip[];
  storageMode: "file" | "supabase";
}) {
  const router = useRouter();
  const [trips, setTrips] = React.useState(initialTrips);
  const [filter, setFilter] = React.useState<JourneyFilter>("all");
  const [coverTrip, setCoverTrip] = React.useState<Trip | null>(null);
  const [savingCover, setSavingCover] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<Trip | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [previewTrip, setPreviewTrip] = React.useState<Trip | null>(null);
  const [statusBusy, setStatusBusy] = React.useState<string | null>(null);

  const remoteRef = React.useRef<Trip[]>(initialTrips);

  const applyLocalMerge = React.useCallback(() => {
    setTrips(mergeTripsWithTombstones(remoteRef.current, readLocalTrips()));
  }, []);

  // Guards for the passive refresh triggers (focus / storage / visibility):
  // they fire in bursts, and SSR already shipped the first paint.
  const lastFetchRef = React.useRef(0);
  const inFlightRef = React.useRef(false);

  const refreshTrips = React.useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    lastFetchRef.current = Date.now();
    try {
      const response = await fetch("/api/trips", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { trips?: Trip[] };
        if (Array.isArray(data.trips)) remoteRef.current = data.trips;
      }
    } catch {
      /* server unavailable: the browser mirror still renders */
    } finally {
      inFlightRef.current = false;
      applyLocalMerge();
    }
  }, [applyLocalMerge]);

  // Passive triggers reuse the SSR payload unless it has gone stale.
  const maybeRefreshTrips = React.useCallback(() => {
    if (Date.now() - lastFetchRef.current < PASSIVE_REFRESH_MS) return;
    void refreshTrips();
  }, [refreshTrips]);

  // Hydration must not immediately re-download the list the server just sent.
  React.useEffect(() => {
    remoteRef.current = initialTrips;
    setTrips(mergeTripsWithTombstones(initialTrips, readLocalTrips()));
    lastFetchRef.current = Date.now();
  }, [initialTrips]);

  // Real-time refresh: Studio save, other tabs, and window re-focus.
  React.useEffect(() => {
    const onLocalUpdate = () => {
      applyLocalMerge();
      void refreshTrips();
    };
    const onPassiveUpdate = () => {
      applyLocalMerge();
      maybeRefreshTrips();
    };
    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === LOCAL_TRIPS_KEY ||
        event.key === LEGACY_STUDIO_TRIP_KEY
      ) {
        onPassiveUpdate();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onPassiveUpdate();
    };
    window.addEventListener(TRIPS_UPDATED_EVENT, onLocalUpdate);
    window.addEventListener("focus", onPassiveUpdate);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(TRIPS_UPDATED_EVENT, onLocalUpdate);
      window.removeEventListener("focus", onPassiveUpdate);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [applyLocalMerge, refreshTrips, maybeRefreshTrips]);

  // Shareable read-only link: /journeys?preview=<trip id>
  React.useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("preview");
    if (!id) return;
    const match = mergeTripsWithTombstones(remoteRef.current, readLocalTrips()).find(
      (trip) => trip.id === id,
    );
    if (match) setPreviewTrip(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalDays = trips.reduce((sum, trip) => sum + trip.days.length, 0);
  const totalStops = trips.reduce((sum, trip) => sum + trip.items.length, 0);
  const countries = new Set(trips.map((trip) => trip.country)).size;
  const planningCount = trips.filter((trip) => matchesFilter(trip, "planning")).length;
  const completedCount = trips.filter((trip) => matchesFilter(trip, "completed")).length;

  const visible = trips
    .filter((trip) => matchesFilter(trip, filter))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  async function applyCover(cover: CoverPreference) {
    if (!coverTrip) return;
    setSavingCover(true);
    try {
      const trip: Trip = {
        ...coverTrip,
        cover,
        updatedAt: new Date().toISOString(),
      };
      const requestGeneration = readDeleteTombstones().length;
      const response = await fetch(`/api/trips/${coverTrip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patch: { cover, updatedAt: trip.updatedAt } }),
      });
      if (!response.ok) throw new Error("封面保存失败");
      const data = (await response.json()) as { trip: Trip };
      if (requestGeneration !== readDeleteTombstones().length) return;
      saveLocalTrip(data.trip);
      remoteRef.current = remoteRef.current.map((entry) =>
        entry.id === data.trip.id ? data.trip : entry,
      );
      setTrips((current) =>
        current.map((entry) => (entry.id === data.trip.id ? data.trip : entry)),
      );
      emitTripsUpdated();
      setCoverTrip(null);
      toast.success("封面已更新", {
        description:
          cover.mode === "first"
            ? "使用首日首个核心景点图片"
            : cover.mode === "wallpaper"
              ? `精选壁纸 · ${cover.label ?? "目的地主题"}`
              : cover.mode === "upload"
                ? "本地图片已在 Canvas 压缩后保存"
                : "已从行程图库选择",
      });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "封面保存失败");
    } finally {
      setSavingCover(false);
    }
  }

  async function updateStatus(trip: Trip, status: Trip["status"]) {
    if (statusBusy) return;
    setStatusBusy(trip.id);
    try {
      const next: Trip = { ...trip, status, updatedAt: new Date().toISOString() };
      const requestGeneration = readDeleteTombstones().length;
      const response = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patch: { status, updatedAt: next.updatedAt } }),
      });
      if (!response.ok) throw new Error("状态更新失败");
      const data = (await response.json()) as { trip: Trip };
      if (requestGeneration !== readDeleteTombstones().length) return;
      saveLocalTrip(data.trip);
      remoteRef.current = remoteRef.current.map((entry) =>
        entry.id === data.trip.id ? data.trip : entry,
      );
      setTrips((current) =>
        current.map((entry) => (entry.id === data.trip.id ? data.trip : entry)),
      );
      emitTripsUpdated();
      toast.success("行程状态已更新", {
        description: `${trip.title} · ${statusMeta[status].label}`,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "状态更新失败");
    } finally {
      setStatusBusy(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/trips/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("删除失败");
      removeLocalTrip(deleteTarget.id);
      remoteRef.current = remoteRef.current.filter(
        (trip) => trip.id !== deleteTarget.id,
      );
      setTrips((current) =>
        current.filter((trip) => trip.id !== deleteTarget.id),
      );
      emitTripsUpdated();
      toast.success("行程已删除", { description: deleteTarget.title });
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="relative overflow-hidden border-b border-[#d9a05f]/20 bg-[#101411] text-[#f4efe5]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-24 -top-40 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(215,162,99,0.23),transparent_66%)] blur-2xl" />
          <div className="absolute inset-0 opacity-[0.14] paper-grid [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
          <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#d9a05f]/45 to-transparent" />
        </div>
        <div className="relative mx-auto max-w-[1440px] px-5 pb-10 pt-11 lg:px-8 lg:pb-14 lg:pt-14">
          <div className="flex flex-col justify-between gap-9 lg:flex-row lg:items-end">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#b5a78f]">
                  My Journeys
                </span>
                <span className="h-1 w-1 rounded-full bg-[#d9a05f]" />
                <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#e3b788]">
                  我的行囊
                </span>
              </div>
              <h1 className="font-display-serif not-italic mt-4 max-w-4xl text-balance text-[30px] font-bold leading-[1.1] tracking-[-0.025em] text-[#f8f2e7] sm:text-[36px] lg:text-[56px]">
                行囊里装的不是路途，
                <span className="not-italic block">
                  是即将与你
                  <br className="sm:hidden" />
                  <span className="not-italic text-[#e3b788]">重逢的异乡</span>。
                </span>
              </h1>
              <p className="mt-5 max-w-2xl text-[13px] leading-[1.9] text-[#c9c1b2]">
                那些被串联起的街角、车次与落脚的灯火，都已在此静候。随时翻阅，或者就此推门出发。
              </p>
              <div className="mt-5 flex items-center gap-3">
                <span className="h-px w-8 bg-[#d9a05f]/55" />
                <span className="font-mono text-[8px] uppercase tracking-[0.22em] text-[#a89c88]">
                  Crafted journeys · since 2026
                </span>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-3 lg:items-end">
              <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-[#948b7d]">
                Continue the journey · 继续一段路
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/briefing"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-10 gap-2 border-white/15 bg-white/[0.03] px-4 text-[11px] text-[#e9e1d3] hover:border-[#d9a05f]/45 hover:bg-white/[0.07] hover:text-white",
                  )}
                >
                  <Compass className="h-3.5 w-3.5" />
                  去风物志找灵感
                </Link>
                <Link
                  href="/studio?trip=trip-kyoto-autumn"
                  className={cn(
                    buttonVariants({ variant: "clay", size: "sm" }),
                    "h-10 gap-2 bg-[#d7a263] px-4 text-[11px] font-medium text-[#18120c] shadow-[0_12px_32px_-16px_rgba(217,162,99,0.75)] hover:bg-[#e3b17a]",
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  打开造物台
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-2xl">
            {[
              { icon: Route, label: "行程", value: trips.length },
              { icon: CalendarDays, label: "在路上的日子", value: totalDays },
              { icon: Globe2, label: "国家", value: countries },
              { icon: MapPin, label: "原子节点", value: totalStops },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-3 backdrop-blur-sm"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.06] text-[#d9b384]">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </span>
                  <span>
                    <span className="block font-mono text-[16px] leading-none tabular-nums text-[#f4eddf]">
                      {formatNumber(stat.value)}
                    </span>
                    <span className="mt-1 block font-mono text-[7.5px] uppercase tracking-[0.12em] text-[#9f9788]">
                      {stat.label}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-5 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 py-4">
          <div className="flex items-center gap-1">
            {filterItems.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`journey-filter-${item.id}`}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-[11px] transition-colors",
                  filter === item.id
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "ml-1.5 font-mono text-[8px]",
                    filter === item.id
                      ? "text-background/50"
                      : "text-muted-foreground/40",
                  )}
                >
                  {item.id === "all"
                    ? trips.length
                    : item.id === "planning"
                      ? planningCount
                      : completedCount}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground/60">
              {storageMode === "supabase" ? "Cloud sync" : "Local JSON"} · {visible.length} results
            </span>
            <span className="h-1 w-1 rounded-full bg-moss" />
          </div>
        </div>

        {visible.length ? (
          <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((trip, index) => (
              <JourneyCard
                key={trip.id}
                trip={trip}
                index={index}
                onCover={setCoverTrip}
                onDelete={setDeleteTarget}
                onPreview={setPreviewTrip}
                onStatus={(target, status) => void updateStatus(target, status)}
              />
            ))}
            <Link
              href="/briefing"
              className="group flex min-h-[280px] flex-col justify-between rounded-2xl border border-dashed border-border bg-card/20 p-5 transition-colors hover:border-clay/30 hover:bg-card/50"
            >
              <div className="flex items-center justify-between">
                <span className="eyebrow">Next chapter</span>
                <span className="grid h-8 w-8 place-items-center rounded-full border border-border text-muted-foreground transition-colors group-hover:border-clay/30 group-hover:text-clay">
                  <Plus className="h-3.5 w-3.5" />
                </span>
              </div>
              <div>
                <h3 className="serif text-[24px] leading-snug text-foreground/80">
                  下一段路，
                  <br />
                  还在地图上。
                </h3>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  从风物志开始，找到下一次出发的理由。
                </p>
                <span className="mt-4 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.13em] text-clay">
                  Read briefing <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid place-items-center rounded-2xl border border-dashed border-border py-24 text-center">
            <Images className="h-7 w-7 text-muted-foreground/25" />
            <p className="mt-3 text-sm text-muted-foreground">这个分类还空着</p>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className="mt-3 text-[11px] text-clay hover:underline"
            >
              查看全部行囊
            </button>
          </div>
        )}

        <div className="mt-14 flex flex-col justify-between gap-3 border-t border-border/70 pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground/55">
            Meridian archive · {trips.length} journeys · {totalDays} days · {totalStops} nodes
          </p>
          <p className="text-[10px] text-muted-foreground/60">
            封面支持行程图库 / 目的地壁纸 / 本地上传；只读行程单可打印或分享。
          </p>
        </div>
      </div>

      <CoverImagePickerModal
        trip={coverTrip}
        open={Boolean(coverTrip)}
        onOpenChange={(open) => !open && !savingCover && setCoverTrip(null)}
        onApply={applyCover}
        saving={savingCover}
      />

      <JourneyPreviewDialog
        trip={previewTrip}
        open={Boolean(previewTrip)}
        onOpenChange={(open) => !open && setPreviewTrip(null)}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-destructive" />
              删除这段行囊？
            </DialogTitle>
            <DialogDescription>
              「{deleteTarget?.title}」将从本地存储中永久移除，素材和票据也会一起删除。这个操作无法撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
              保留
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={deleting}
              onClick={() => void confirmDelete()}
            >
              删除行程
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
