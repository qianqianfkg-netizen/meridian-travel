"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  Check,
  Cloud,
  Compass,
  HardDrive,
  MapPin,
  Save,
  Sparkles,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AtomLibraryPanel } from "@/components/studio/atom-library-panel";
import { TimelinePanel } from "@/components/studio/timeline";
import { DayMapPanel } from "@/components/studio/map-panel";
import { TicketDialog } from "@/components/studio/ticket-dialog";
import { TimelineDetailDrawer } from "@/components/studio/timeline-detail-drawer";
import { CoverImagePickerModal } from "@/components/journeys/cover-image-picker-modal";
import { useStudioStore, itemsForDay } from "@/store/studio-store";
import { useTripStore } from "@/store/useTripStore";
import { useTripRouting } from "@/hooks/use-trip-routing";
import { makeDraftTripFromDestination } from "@/lib/briefing-trip";
import { findArchiveBriefing } from "@/lib/briefings";
import { getProjectCountries, type CoverPreference, type Trip } from "@/types/schema";
import { dateRange } from "@/lib/utils";
import { haversineKm } from "@/lib/geo";
import { coverFallback, firstTripImage } from "@/lib/cover";
import {
  emitTripsUpdated,
  LEGACY_STUDIO_TRIP_KEY,
  LEGACY_TRIP_MIRROR_KEY,
  mergeTrips,
  readLocalTrips,
  saveLocalTrip,
} from "@/lib/trips-local";
import { cn } from "@/lib/utils";

export function StudioClient({
  initialTrip,
  storageMode,
}: {
  initialTrip: Trip;
  storageMode: "file" | "supabase";
}) {
  const trip = useStudioStore((state) => state.trip);
  const setTrip = useStudioStore((state) => state.setTrip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const dirty = useStudioStore((state) => state.dirty);
  const saving = useStudioStore((state) => state.saving);
  const renameTrip = useStudioStore((state) => state.renameTrip);
  const updateTripMeta = useStudioStore((state) => state.updateTripMeta);
  const updateTripDates = useStudioStore((state) => state.updateTripDates);
  const undoTripDates = useStudioStore((state) => state.undoTripDates);
  const setCover = useStudioStore((state) => state.setCover);
  const addEntities = useStudioStore((state) => state.addEntities);
  const markSaving = useStudioStore((state) => state.markSaving);
  const markSaved = useStudioStore((state) => state.markSaved);
  const editRevision = useStudioStore((state) => state.editRevision);
  const [ticketOpen, setTicketOpen] = React.useState(false);
  const [ticketDay, setTicketDay] = React.useState(0);
  const [coverOpen, setCoverOpen] = React.useState(false);

  useTripRouting();

  React.useEffect(() => {
    const local = readLocalTrips().find((entry) => entry.id === initialTrip.id);
    setTrip(local && local.updatedAt > initialTrip.updatedAt ? local : initialTrip);
  }, [initialTrip, setTrip]);

  // Journeys → Studio handoff via `?trip=<id>`: when the server could not see
  // the trip (Supabase empty / RLS / serverless cold cache), load the browser
  // mirror so the saved itinerary still opens for editing.
  React.useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("trip");
    if (!requested || requested === initialTrip.id) return;
    const local = mergeTrips([initialTrip], readLocalTrips()).find(
      (entry) => entry.id === requested,
    );
    if (!local) {
      toast.error("未找到行程", { description: `没有找到 ID 为 ${requested} 的行程` });
      return;
    }
    setTrip(local);
    toast.message("已从浏览器缓存载入行程", {
      description: local.title,
    });
  }, [initialTrip, setTrip]);

  /**
   * Briefing → Studio handoff.
   *
   * The briefing page writes a one-shot `handoff` into the persisted trip
   * store, then pushes `/studio?from=briefing&country=XX`. We build a local
   * draft here; saving is still an explicit user action.
   */
  React.useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("from") !== "briefing") return;

    const apply = async () => {
      await useTripStore.persist.rehydrate();
      if (cancelled) return;
      const state = useTripStore.getState();
      const handoff = state.handoff;
      const archive = handoff ? null : findArchiveBriefing(params.get("country") ?? "");
      if (!handoff && !archive) {
        toast.message("没有找到风物志交接信息，已打开默认行程");
        return;
      }
      const draft = makeDraftTripFromDestination(
        handoff
          ? {
              countryName: handoff.countryName,
              countryCode: handoff.countryCode,
              timezone: handoff.timezone,
              currencyCode: handoff.currencyCode,
              summary: handoff.summary,
              countries: handoff.countries,
              destination: handoff.destination,
              title: handoff.title,
              seedHighlights: handoff.seedHighlights,
            }
          : {
              countryName: archive!.countryName,
              countryCode: archive!.countryCode,
              timezone: archive!.timezone,
              currencyCode: archive!.currencyCode,
              summary: archive!.summary,
            },
      );
      setTrip(draft);
      state.clearHandoff();
      window.history.replaceState({}, "", "/studio");
      const handoffLabel =
        draft.countries && draft.countries.length > 1
          ? draft.countries.join(" · ")
          : draft.title.replace(/ · 未命名行程$/, "");
      toast.success(`已从风物志带入「${handoffLabel}」`, {
        description: "直接开始排时间轴；确认后再点「保存行程」写入行囊。",
      });
    };

    void apply();
    return () => {
      cancelled = true;
    };
  }, [setTrip]);

  const save = React.useCallback(async () => {
    if (saving) return;
    markSaving(true);
    const current = useStudioStore.getState().trip;
    const requestRevision = useStudioStore.getState().editRevision;
    // Default cover: Day 1's first core attraction image, or the destination
    // SVG art when the trip has no images yet.
    const snapshotCover: CoverPreference =
      current.cover.mode === "first" && !current.cover.image
        ? {
            mode: "first",
            image:
              firstTripImage(current) ??
              coverFallback[current.countryCode ?? "JP"] ??
              "/art/globe-cover.svg",
            label: current.cover.label ?? "首日首景（自动提取）",
          }
        : current.cover;
    const payload: Trip = {
      ...current,
      cover: snapshotCover,
      updatedAt: new Date().toISOString(),
    };

    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip: payload }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(body?.error ?? "保存失败");
      }
      const data = (await response.json()) as { trip: Trip };
      const applied = markSaved(data.trip, payload.id, requestRevision);
      const localWrite = saveLocalTrip(applied ? data.trip : current);
      if (localWrite.ok) {
        emitTripsUpdated();
        try {
          window.localStorage.setItem(
            LEGACY_TRIP_MIRROR_KEY,
            JSON.stringify(applied ? data.trip : current),
          );
        } catch {
          /* canonical localStorage mirror already succeeded */
        }
      }
      if (!applied) {
        markSaving(false);
        toast.message("保存已完成，但期间有新编辑", {
          description: "云端回包未覆盖新草稿，请再次保存。",
        });
        return;
      }
      markSaving(false);
      toast.success("已同步云端", {
        description: localWrite.ok
          ? "行程已写入服务器并保存在本机，我的行囊可立即查看。"
          : "行程已写入服务器，但本机存储失败；请检查浏览器存储空间。",
      });
      if (!localWrite.ok) {
        toast.error("仅同步云端", { description: localWrite.error });
      }
      return;
    } catch (error) {
      const localWrite = saveLocalTrip(payload);
      if (localWrite.ok) {
        emitTripsUpdated();
        try {
          window.localStorage.setItem(LEGACY_TRIP_MIRROR_KEY, JSON.stringify(payload));
        } catch {
          /* canonical localStorage mirror already succeeded */
        }
      }
      markSaving(false);
      const message = error instanceof Error ? error.message : "保存失败";
      if (!localWrite.ok) {
        toast.error("保存失败，请检查存储空间或网络", {
          description: `${message}；${localWrite.error ?? "本机存储失败"}`,
        });
        return;
      }
      toast.error("仅保存在本机", {
        description: `${message}；已写入本机，稍后可重试云端同步。`,
      });
    }
  }, [markSaved, markSaving, saving]);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!useStudioStore.getState().dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function changeDates(nextStart: string, nextEnd: string) {
    const before = useStudioStore.getState().trip;
    const result = updateTripDates(nextStart, nextEnd);
    if (result && typeof result === "object" && "blocked" in result) {
      const details = [
        result.affectedItems > 0 ? `${result.affectedItems} 个日程项目` : null,
        result.affectedNotes > 0 ? `${result.affectedNotes} 条每日备注` : null,
      ].filter(Boolean);
      const confirmed = window.confirm(
        `缩短后受影响：${details.join("、")}。这些内容将被移除，是否继续？`,
      );
      if (!confirmed) return;
      if (updateTripDates(nextStart, nextEnd, { confirmed: true }) === true) {
        toast.success("行程日期已更新", {
          action: {
            label: "撤销",
            onClick: () => {
              undoTripDates(before);
              toast.message("已撤销日期变更");
            },
          },
        });
      }
    }
  }

  function smartFill() {
    const state = useStudioStore.getState();
    const used = new Set(state.trip.items.map((item) => item.entityId));
    const dayItems = itemsForDay(state.trip, state.selectedDay);
    const anchor =
      [...dayItems].reverse().find((item) => item.geo)?.geo ??
      state.trip.items.find((item) => item.geo)?.geo ??
      state.trip.entities[0]?.coordinates ??
      null;
    const candidates = state.trip.entities
      .filter((entity) => !used.has(entity.id) && entity.category !== "hotel")
      .sort((a, b) => {
        if (!anchor) return a.name.localeCompare(b.name);
        return haversineKm(anchor, a.coordinates) - haversineKm(anchor, b.coordinates);
      })
      .slice(0, 3);
    if (!candidates.length) {
      toast.message("素材库里暂时没有可补位的项目");
      return;
    }
    addEntities(candidates);
    toast.success(`已按地理距离补入 ${candidates.length} 个素材`, {
      description: candidates.map((entity) => entity.name).join(" · "),
    });
  }

  function openTickets(dayIndex?: number) {
    setTicketDay(dayIndex ?? useStudioStore.getState().selectedDay);
    setTicketOpen(true);
  }

  const day = trip.days[selectedDay];
  const itemCount = trip.items.length;
  const attractionCount = trip.items.filter((item) => item.kind === "activity").length;
  const mealCount = trip.items.filter((item) => item.kind === "meal").length;
  const hotelCount = trip.items.filter((item) => item.kind === "hotel").length;

  const tripCountries = getProjectCountries(trip);

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-[640px] flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border/70 bg-card/25">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 lg:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link
                href="/journeys"
                className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="h-2.5 w-2.5" />
                Journeys
              </Link>
              <span className="text-border">/</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.15em] text-clay">
                Studio
              </span>
              <span className="text-border">/</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.15em] text-muted-foreground">
                {trip.countryCode ?? "TRIP"} · {trip.currency}
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <input
                value={trip.title}
                onChange={(event) => renameTrip(event.target.value)}
                data-testid="trip-title-input"
                className="min-w-0 max-w-full flex-1 truncate border-0 bg-transparent text-[19px] font-semibold leading-tight tracking-[-0.03em] outline-none focus:ring-0 lg:text-[21px]"
                aria-label="行程标题"
              />
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  dirty ? "bg-amber-500" : "bg-moss",
                )}
                title={dirty ? "有未保存的修改" : "已保存"}
              />
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[9px] text-muted-foreground">
              <label className="flex items-center gap-1">
                <MapPin className="h-2.5 w-2.5" />
                <input
                  value={trip.destination}
                  onChange={(event) =>
                    updateTripMeta({ destination: event.target.value })
                  }
                  data-testid="trip-destination-input"
                  className="w-[110px] rounded border border-transparent bg-transparent px-0.5 py-px text-[9px] outline-none hover:border-border focus:border-clay/40"
                  aria-label="目的地"
                />
                <span className="text-muted-foreground/60">·</span>
                <span>
                  {tripCountries.length > 1
                    ? `联游 · ${tripCountries.length} 国`
                    : trip.country}
                </span>
              </label>
              <span className="flex items-center gap-1 font-mono">
                <CalendarDays className="h-2.5 w-2.5" />
                <input
                  type="date"
                  value={trip.startDate}
                  onChange={(event) => {
                    const nextStart = event.target.value;
                    const nextEnd = trip.endDate < nextStart ? nextStart : trip.endDate;
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextStart)) return;
                    changeDates(nextStart, nextEnd);
                  }}
                  data-testid="trip-start-date"
                  className="w-[92px] rounded border border-transparent bg-transparent font-mono text-[9px] outline-none hover:border-border focus:border-clay/40"
                  aria-label="开始日期"
                />
                <span className="text-muted-foreground/50">→</span>
                <input
                  type="date"
                  value={trip.endDate}
                  onChange={(event) => {
                    const nextEnd = event.target.value;
                    const nextStart =
                      trip.startDate > nextEnd ? nextEnd : trip.startDate;
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextEnd)) return;
                    changeDates(nextStart, nextEnd);
                  }}
                  data-testid="trip-end-date"
                  className="w-[92px] rounded border border-transparent bg-transparent font-mono text-[9px] outline-none hover:border-border focus:border-clay/40"
                  aria-label="结束日期"
                />
                <span className="text-muted-foreground/45">
                  {dateRange(trip.startDate, trip.endDate)}
                </span>
              </span>
              <span className="flex items-center gap-1 font-mono">
                <Timer className="h-2.5 w-2.5" />
                {trip.days.length} 天 · {itemCount} 节点
              </span>
              <span className="hidden items-center gap-1 font-mono sm:flex">
                <Compass className="h-2.5 w-2.5" />
                {trip.timeZone}
              </span>
              <span className="hidden items-center gap-1.5 font-mono text-[8px] text-muted-foreground/60 md:flex">
                <span className="rounded bg-blue-500/10 px-1 py-px text-blue-600 dark:text-blue-300">
                  🏛 {attractionCount}
                </span>
                <span className="rounded bg-amber-500/10 px-1 py-px text-amber-700 dark:text-amber-300">
                  🍽 {mealCount}
                </span>
                <span className="rounded bg-violet-500/10 px-1 py-px text-violet-600 dark:text-violet-300">
                  🛏 {hotelCount}
                </span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <span className="mr-1 hidden items-center gap-1 rounded-full border border-border bg-card px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground sm:flex">
              {storageMode === "supabase" ? (
                <Cloud className="h-2.5 w-2.5" />
              ) : (
                <HardDrive className="h-2.5 w-2.5" />
              )}
              {storageMode === "supabase" ? "Supabase" : "Local JSON"}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={smartFill}
              className="hidden h-8 gap-1.5 text-[10px] sm:flex"
            >
              <Sparkles className="h-3 w-3 text-clay" />
              按距离补位
            </Button>
            <button
              type="button"
              onClick={() => setCoverOpen(true)}
              data-testid="open-cover-picker"
              className="hidden h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-[10px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay md:flex"
            >
              <Camera className="h-3 w-3" />
              🖼️ 更换封面
            </button>
            <Link
              href="/journeys"
              className="hidden h-8 items-center rounded-lg border border-border px-2.5 text-[10px] text-muted-foreground transition-colors hover:text-foreground md:flex"
            >
              行囊
            </Link>
            <Button
              type="button"
              size="sm"
              variant={dirty ? "default" : "outline"}
              onClick={() => void save()}
              loading={saving}
              data-testid="save-trip-button"
              className="h-8 gap-1.5 text-[10px]"
            >
              {!saving && !dirty ? (
                <Check className="h-3 w-3 text-moss" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              {saving ? "保存中…" : "💾 保存行程至我的行囊"}
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-border/50 px-4 py-1.5 lg:px-5">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-4 px-1.5 font-mono text-[8px]">
              D{selectedDay + 1}
            </Badge>
            <span className="truncate text-[9px] text-muted-foreground">
              {day ? `${day.date} · ${day.title ?? "自由安排"}` : ""}
            </span>
          </div>
          <span className="hidden font-mono text-[8px] uppercase tracking-[0.14em] text-muted-foreground/50 sm:block">
            dnd-kit · hotel inheritance · OSRM 2.5s · vision ocr
          </span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[350px_minmax(0,1fr)] lg:auto-rows-[680px] xl:grid-cols-[390px_minmax(0,1fr)_374px] xl:auto-rows-[minmax(0,1fr)] xl:overflow-hidden">
        <div className="h-[700px] min-h-0 lg:h-auto">
          <AtomLibraryPanel />
        </div>
        <div className="h-[660px] min-h-0 lg:h-auto">
          <TimelinePanel onOpenTickets={openTickets} />
        </div>
        <div className="h-[600px] min-h-0 lg:col-span-2 lg:h-auto xl:col-span-1">
          <DayMapPanel />
        </div>
      </div>

      <TicketDialog
        open={ticketOpen}
        onOpenChange={setTicketOpen}
        targetDay={ticketDay}
      />
      <CoverImagePickerModal
        trip={trip}
        open={coverOpen}
        onOpenChange={setCoverOpen}
        onApply={(cover) => {
          setCover(cover);
          setCoverOpen(false);
          toast.success("封面已应用", {
            description: "保存行程后会同步到「我的行囊」。",
          });
        }}
      />
      <TimelineDetailDrawer />
    </div>
  );
}
