"use client";

import * as React from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRight,
  BedDouble,
  Bus,
  CalendarPlus,
  Car,
  ChevronRight,
  CircleDot,
  Clock3,
  GripVertical,
  Hotel,
  ImagePlus,
  MoreHorizontal,
  MoveRight,
  Plane,
  Plus,
  ScanLine,
  Ship,
  Sparkles,
  StickyNote,
  Ticket,
  TrainFront,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import {
  itemsForDay,
  useStudioStore,
  type DriveLeg,
} from "@/store/studio-store";
import { formatDrive } from "@/lib/routing";
import type { ItineraryItem, TransportTicket } from "@/types/schema";
import { cn } from "@/lib/utils";
import { dayNumber, shortDate, weekday } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { SafeImage } from "@/components/ui/safe-image";
import { categoryMeta } from "@/components/studio/library-panel";
import { HotelSlot } from "@/components/studio/hotel-slot";

const transportIcon = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  ferry: Ship,
  drive: Car,
} as const;

function timeRange(item: ItineraryItem) {
  return item.endTime ? `${item.startTime} – ${item.endTime}` : item.startTime;
}

function shortPlace(value: string) {
  return value.split(/[·(（]/)[0]?.trim() ?? value;
}

/** Effective scheduled minutes for a node, tolerant of legacy rows. */
function itemMinutes(item: ItineraryItem) {
  if (item.durationMin && item.durationMin > 0) return item.durationMin;
  if (item.endTime) {
    const [sh = 0, sm = 0] = item.startTime.split(":").map(Number);
    const [eh = 0, em = 0] = item.endTime.split(":").map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (diff > 0) return diff;
  }
  if (item.kind === "meal") return 75;
  if (item.kind === "note") return 30;
  if (item.kind === "activity") return 90;
  return 0;
}

type DayLegLike = {
  hotelPrevToFirst?: DriveLeg;
  itemsToNext: Record<string, DriveLeg>;
  lastToHotelNext?: DriveLeg;
};

function totalDriveMinutes(legs?: DayLegLike) {
  if (!legs) return 0;
  const values = [
    legs.hotelPrevToFirst?.minutes,
    ...Object.values(legs.itemsToNext ?? {}).map((leg) => leg.minutes),
    legs.lastToHotelNext?.minutes,
  ].filter((value): value is number => typeof value === "number");
  return Math.round(values.reduce((sum, value) => sum + value, 0));
}

/* ------------------------------------------------------------------ */
/* Drive connector                                                     */
/* ------------------------------------------------------------------ */

function DriveConnector({
  drive,
  testId,
  waiting,
}: {
  drive?: DriveLeg;
  testId: string;
  waiting?: boolean;
}) {
  return (
    <div
      data-testid={testId}
      data-drive-minutes={drive ? Math.max(1, Math.round(drive.minutes)) : ""}
      data-drive-km={drive ? drive.distanceKm.toFixed(1) : ""}
      className="relative flex min-h-[26px] items-center gap-1.5 pl-[15px]"
    >
      <span className="absolute bottom-0 left-[7px] top-0 w-px bg-gradient-to-b from-border via-border to-border/40" />
      <span className="relative z-10 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-border bg-card text-clay">
        <Car className="h-2.5 w-2.5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        {drive ? (
          <>
            <span className="truncate font-mono text-[8px] text-muted-foreground">
              {formatDrive(drive)}
            </span>
            <span
              className={cn(
                "shrink-0 rounded px-1 py-px font-mono text-[6.5px] uppercase tracking-wider",
                drive.source === "osrm"
                  ? "bg-moss/10 text-moss"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
              )}
            >
              {drive.source === "osrm" ? "OSRM" : "估算"}
            </span>
          </>
        ) : waiting ? (
          <span className="font-mono text-[8px] text-muted-foreground/45">计算车程…</span>
        ) : (
          <span className="font-mono text-[7.5px] uppercase tracking-[0.12em] text-muted-foreground/30">
            no coordinates
          </span>
        )}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Card quick menu                                                     */
/* ------------------------------------------------------------------ */

function ItemMenu({
  item,
  dayCount,
  onClose,
}: {
  item: ItineraryItem;
  dayCount: number;
  onClose: () => void;
}) {
  const moveItem = useStudioStore((state) => state.moveItem);
  return (
    <div
      data-card-menu
      className="absolute right-1 top-8 z-30 w-[142px] overflow-hidden rounded-lg border border-border bg-card p-1 shadow-float"
    >
      <p className="px-1.5 py-1 font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground/60">
        ↪️ 移至其他日期
      </p>
      <div className="thin-scroll max-h-[168px] space-y-0.5 overflow-y-auto">
        {Array.from({ length: dayCount }, (_, day) => day)
          .filter((day) => day !== item.dayIndex)
          .map((day) => (
            <button
              key={day}
              type="button"
              data-testid={`move-${item.id}-day-${day}`}
              onClick={(event) => {
                event.stopPropagation();
                moveItem(item.id, day);
                onClose();
                toast.success(`已移至 Day ${day + 1}`);
              }}
              className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left text-[9.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <span>移至 Day {day + 1}</span>
              <ArrowRight className="h-2.5 w-2.5" />
            </button>
          ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

function TransportCard({ item }: { item: ItineraryItem }) {
  const removeItem = useStudioStore((state) => state.removeItem);
  const ticket: TransportTicket | undefined = item.ticket;
  const Icon = transportIcon[ticket?.mode ?? "train"];
  const from = shortPlace(ticket?.fromName ?? item.title.split("→")[0] ?? "出发");
  const to = shortPlace(ticket?.toName ?? item.title.split("→")[1] ?? "到达");
  const depart = ticket?.departAt?.match(/T(\d{2}:\d{2})/)?.[1] ?? item.startTime;
  const arrive = ticket?.arriveAt?.match(/T(\d{2}:\d{2})/)?.[1] ?? item.endTime;

  return (
    <div
      data-testid="transport-card"
      data-ticket-code={ticket?.code ?? ""}
      className="group relative overflow-hidden rounded-xl border border-clay/25 bg-card shadow-sm transition-all hover:border-clay/45 hover:shadow-card"
    >
      <span className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-clay via-clay/50 to-transparent" />
      <div className="flex items-center justify-between border-b border-dashed border-border/70 px-2.5 py-1.5">
        <span className="flex items-center gap-1 rounded bg-clay/10 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-clay">
          <Icon className="h-2.5 w-2.5" strokeWidth={1.8} />
          {ticket?.mode ?? "transport"}
        </span>
        <span className="flex items-center gap-1">
          {ticket?.code ? (
            <span className="rounded border border-clay/25 bg-clay/[0.06] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-clay">
              {ticket.code}
            </span>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              removeItem(item.id);
            }}
            className="grid h-5 w-5 place-items-center rounded text-muted-foreground/40 opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
            aria-label="移除票据"
          >
            <Trash2 className="h-2.5 w-2.5" />
          </button>
        </span>
      </div>

      <div className="px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10.5px] font-medium leading-tight">{from}</p>
            <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
              {depart}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-center px-1">
            <span className="font-mono text-[7px] uppercase tracking-wider text-muted-foreground/45">
              {ticket?.mode === "flight" ? "FLY" : "GO"}
            </span>
            <span className="relative mt-0.5 flex w-10 items-center justify-center">
              <span className="h-px w-full bg-gradient-to-r from-border via-clay/50 to-border" />
              <Icon className="absolute h-2.5 w-2.5 bg-card text-clay" />
            </span>
          </div>
          <div className="min-w-0 flex-1 text-right">
            <p className="truncate text-[10.5px] font-medium leading-tight">{to}</p>
            <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
              {arrive ?? "—"}
            </p>
          </div>
        </div>
        <p className="mt-1.5 truncate font-mono text-[8px] text-muted-foreground/65">
          {item.subtitle || ticket?.carrier || "交通票据"}
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-dashed border-border/70 px-2.5 py-1.5">
        <span className="font-mono text-[7.5px] uppercase tracking-wider text-muted-foreground">
          {ticket?.seat ? `SEAT ${ticket.seat}` : "OPEN"}
        </span>
        <span className="font-mono text-[7.5px] text-muted-foreground/55">
          {ticket?.passenger ?? (ticket?.confirmation ? `#${ticket.confirmation}` : "")}
        </span>
      </div>
      <span className="pointer-events-none absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border border-border bg-background" />
      <span className="pointer-events-none absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border border-border bg-background" />
    </div>
  );
}

function ActivityCard({
  item,
  onOpenDetail,
}: {
  item: ItineraryItem;
  onOpenDetail: () => void;
}) {
  const removeItem = useStudioStore((state) => state.removeItem);
  const activeItemId = useStudioStore((state) => state.activeItemId);
  const hoveredItemId = useStudioStore((state) => state.hoveredItemId);
  const active = activeItemId === item.id || hoveredItemId === item.id;
  const meta =
    item.kind === "meal"
      ? categoryMeta.restaurant
      : item.kind === "note"
        ? { label: "手记", icon: StickyNote, color: "text-muted-foreground", bg: "bg-muted" }
        : categoryMeta.attraction;
  const Icon = meta.icon;

  return (
    <div
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("[data-card-menu]")) return;
        onOpenDetail();
      }}
      className={cn(
        "group relative cursor-pointer rounded-xl border p-2.5 transition-all",
        active
          ? "border-clay/40 bg-clay/[0.055] ring-1 ring-clay/15"
          : "border-border/80 bg-card hover:border-foreground/15 hover:shadow-sm",
      )}
    >
      <div className="flex items-start gap-2.5">
        {item.image ? (
          <SafeImage
            src={item.image}
            fallback="/art/kyoto-alt.svg"
            alt={item.title}
            width={240}
            containerClassName="h-12 w-12 shrink-0 rounded-lg"
          />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-muted">
            <StickyNote className="h-4 w-4 text-muted-foreground/60" />
          </span>
        )}
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[8.5px] tabular-nums text-muted-foreground">
              {timeRange(item)}
            </span>
            <span className="flex items-center gap-0.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground/50">
              <Icon className={cn("h-2.5 w-2.5", meta.color)} />
              {meta.label}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[11.5px] font-medium leading-snug">
            {item.title}
          </p>
          {item.subtitle ? (
            <p className="mt-0.5 line-clamp-1 text-[9px] text-muted-foreground">
              {item.subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            removeItem(item.id);
          }}
          className="grid h-6 w-6 place-items-center rounded text-muted-foreground/50 opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
          aria-label="移除行程"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
      <div className="mt-1.5 flex items-center justify-between pl-[58px]">
        <span className="flex items-center gap-1">
          <Clock3 className="h-2.5 w-2.5 text-muted-foreground/40" />
          <span className="font-mono text-[8px] text-muted-foreground/55">
            {item.durationMin
              ? item.durationMin >= 60
                ? `${Math.floor(item.durationMin / 60)}h${item.durationMin % 60 ? ` ${item.durationMin % 60}m` : ""}`
                : `${item.durationMin}m`
              : "自由停留"}
          </span>
        </span>
        <span className="flex items-center gap-0.5 font-mono text-[7.5px] text-clay/70 opacity-0 transition-opacity group-hover:opacity-100">
          档案 <ChevronRight className="h-2.5 w-2.5" />
        </span>
      </div>
    </div>
  );
}

function SortableItem({
  item,
  dayCount,
  onOpenTickets,
}: {
  item: ItineraryItem;
  dayCount: number;
  onOpenTickets: (day: number) => void;
}) {
  const openDetail = useStudioStore((state) => state.openDetail);
  const selectItem = useStudioStore((state) => state.selectItem);
  const setHoveredItem = useStudioStore((state) => state.setHoveredItem);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: { dayIndex: item.dayIndex, kind: item.kind },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
    zIndex: isDragging ? 40 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-item-id={item.id}
      data-item-kind={item.kind}
      data-day-index={item.dayIndex}
      className="relative"
      onPointerEnter={() => setHoveredItem(item.id)}
      onPointerLeave={() => setHoveredItem(null)}
      onClick={() => selectItem(item.id)}
      {...attributes}
      {...listeners}
    >
      <div className="relative">
        <span
          className="absolute -left-1 top-1/2 z-10 -translate-y-1/2 cursor-grab text-muted-foreground/20 opacity-0 transition-opacity group-hover/col:opacity-100 active:cursor-grabbing"
          aria-hidden="true"
        >
          <GripVertical className="h-3 w-3" />
        </span>
        {item.kind === "transport" ? (
          <TransportCard item={item} />
        ) : (
          <ActivityCard
            item={item}
            onOpenDetail={() => {
              if (item.kind === "note") {
                selectItem(item.id);
                return;
              }
              openDetail(item.id);
            }}
          />
        )}
        <button
          type="button"
          data-card-menu-trigger
          onClick={(event) => {
            event.stopPropagation();
            setMenuOpen((value) => !value);
          }}
          className="absolute right-1 top-1 z-20 grid h-5 w-5 place-items-center rounded bg-card/80 text-muted-foreground/40 opacity-0 backdrop-blur transition-all hover:text-foreground group-hover/col:opacity-100"
          aria-label="卡片快捷菜单"
        >
          <MoreHorizontal className="h-3 w-3" />
        </button>
        {menuOpen ? (
          <ItemMenu
            item={item}
            dayCount={dayCount}
            onClose={() => setMenuOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Day column                                                          */
/* ------------------------------------------------------------------ */

function DayColumn({
  dayIndex,
  onOpenTickets,
}: {
  dayIndex: number;
  onOpenTickets: (day: number) => void;
}) {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const setSelectedDay = useStudioStore((state) => state.setSelectedDay);
  const addEntity = useStudioStore((state) => state.addEntity);
  const dayLegs = useStudioStore((state) => state.dayLegs[dayIndex]);
  const routing = useStudioStore((state) => state.routing);
  const day = trip.days[dayIndex];
  const { setNodeRef, isOver } = useDroppable({ id: `day-${dayIndex}` });
  const [entityOver, setEntityOver] = React.useState(false);

  if (!day) return null;
  const items = itemsForDay(trip, dayIndex).filter(
    (item) => item.kind !== "hotel",
  );
  const isSelected = selectedDay === dayIndex;
  const month = day.date.slice(5, 7);
  const ticketCount = items.filter((item) => item.kind === "transport").length;
  const playMinutes = items.reduce((sum, item) => sum + itemMinutes(item), 0);
  const driveMinutes = totalDriveMinutes(dayLegs);
  const loadMinutes = playMinutes + driveMinutes;
  const overloaded = loadMinutes > 10 * 60;
  const playHours = (playMinutes / 60).toFixed(1);

  function dropEntity(event: React.DragEvent) {
    const entityId = event.dataTransfer.getData("application/x-meridian-entity");
    if (!entityId) return;
    event.preventDefault();
    event.stopPropagation();
    setEntityOver(false);
    addEntity(entityId, dayIndex);
    toast.success("素材已排入当天");
  }

  return (
    <div
      ref={setNodeRef}
      data-testid={`day-column-${dayIndex}`}
      data-day={day.index}
      data-day-stops={items.length}
      className={cn(
        "group/col flex h-full w-[266px] shrink-0 flex-col rounded-xl border transition-colors xl:w-[276px]",
        isSelected
          ? "border-foreground/15 bg-card/40"
          : "border-border/60 bg-card/15",
        isOver && "border-clay/50 bg-clay/[0.04]",
        entityOver && "border-clay/60 bg-clay/[0.07]",
      )}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("application/x-meridian-entity")) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setEntityOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setEntityOver(false);
        }
      }}
      onDrop={dropEntity}
    >
      <button
        type="button"
        onClick={() => setSelectedDay(dayIndex)}
        className="group w-full rounded-t-xl border-b border-border/60 px-3.5 pb-2.5 pt-3.5 text-left"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            D{dayIndex + 1}
            {month !== trip.days[dayIndex - 1]?.date.slice(5, 7) ? (
              <span className="text-muted-foreground/45">/ {Number(month)}月</span>
            ) : null}
          </span>
          {isSelected ? (
            <Badge variant="clay" className="h-4 px-1.5 text-[8px]">
              当前
            </Badge>
          ) : (
            <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground/30 opacity-0 group-hover:opacity-100" />
          )}
        </div>
        <div className="mt-1.5 flex items-end gap-2">
          <span className="font-mono text-[34px] font-light leading-none tracking-[-0.06em]">
            {dayNumber(day.date)}
          </span>
          <span className="mb-0.5 flex min-w-0 flex-col">
            <span className="text-[10px] text-muted-foreground">
              {weekday(day.date)} · {shortDate(day.date)}
            </span>
            <span className="mt-0.5 line-clamp-1 text-[11px] font-medium">
              {day.title ?? "自由安排"}
            </span>
          </span>
        </div>
        <div
          data-testid={`day-load-${dayIndex}`}
          data-play-minutes={playMinutes}
          data-drive-minutes={driveMinutes}
          data-load-minutes={loadMinutes}
          data-overloaded={overloaded ? "true" : "false"}
          title={`当日总负荷约 ${(loadMinutes / 60).toFixed(1)} 小时`}
          className={cn(
            "mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border px-1.5 py-1 font-mono text-[8px] leading-tight tracking-[-0.01em] transition-colors",
            overloaded
              ? "border-amber-500/35 bg-amber-500/[0.1] text-amber-700 dark:text-amber-300"
              : "border-border/60 bg-muted/35 text-foreground/65",
          )}
        >
          <span className="whitespace-nowrap">⏱️ 预计游玩 {playHours} 小时</span>
          <span className="text-border">+</span>
          <span className="whitespace-nowrap">🚗 累计车程 {driveMinutes} 分钟</span>
          {overloaded ? (
            <span className="ml-auto whitespace-nowrap font-medium">
              ⚠️ 当日行程较满
            </span>
          ) : null}
        </div>
      </button>

      <div className="thin-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
        <HotelSlot dayIndex={dayIndex} variant="prev" />

        {items.length === 0 ? (
          <>
            {dayLegs?.hotelPrevToFirst || routing ? (
              <DriveConnector
                testId={`drive-${dayIndex}-start-empty`}
                drive={dayLegs?.hotelPrevToFirst}
                waiting={routing}
              />
            ) : null}
            <div className="grid h-28 place-items-center rounded-lg border border-dashed border-border/80 text-center">
              <div>
                <CircleDot className="mx-auto h-4 w-4 text-muted-foreground/25" />
                <p className="mt-2 text-[10px] text-muted-foreground/70">这一天还很空</p>
                <p className="mt-1 text-[9px] text-muted-foreground/45">
                  从左侧拖入素材，或添加交通
                </p>
              </div>
            </div>
          </>
        ) : null}

        <SortableContext
          items={items.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-1.5">
            {items.length && (dayLegs?.hotelPrevToFirst || routing) ? (
              <DriveConnector
                testId={`drive-${dayIndex}-prev-to-first`}
                drive={dayLegs?.hotelPrevToFirst}
                waiting={routing}
              />
            ) : null}
            {items.map((item, index) => (
              <React.Fragment key={item.id}>
                <SortableItem
                  item={item}
                  dayCount={trip.days.length}
                  onOpenTickets={onOpenTickets}
                />
                {index < items.length - 1 &&
                (dayLegs?.itemsToNext[item.id] || routing) ? (
                  <DriveConnector
                    testId={`drive-${dayIndex}-${item.id}`}
                    drive={dayLegs?.itemsToNext[item.id]}
                    waiting={routing}
                  />
                ) : null}
              </React.Fragment>
            ))}
            {items.length && (dayLegs?.lastToHotelNext || routing) ? (
              <DriveConnector
                testId={`drive-${dayIndex}-last-to-hotel`}
                drive={dayLegs?.lastToHotelNext}
                waiting={routing}
              />
            ) : null}
          </div>
        </SortableContext>

        <HotelSlot dayIndex={dayIndex} variant="next" />

        <div className="flex items-center justify-between rounded-lg border border-border/50 bg-card/40 px-2 py-1.5">
          <button
            type="button"
            onClick={() => onOpenTickets(dayIndex)}
            data-testid={`add-transport-${dayIndex}`}
            className="flex items-center gap-1 text-[9px] text-muted-foreground transition-colors hover:text-clay"
          >
            <Plane className="h-2.5 w-2.5" />
            <TrainFront className="h-2.5 w-2.5" />
            <span>添加交通</span>
          </button>
          <span className="flex items-center gap-1 font-mono text-[7.5px] text-muted-foreground/45">
            <MoveRight className="h-2.5 w-2.5" />
            {ticketCount ? `${ticketCount} 票` : "Vision OCR"}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border/50 px-3 py-2">
        <span className="font-mono text-[8px] text-muted-foreground/55">
          {items.length} stops
        </span>
        <span className="font-mono text-[8px] text-muted-foreground/35">{day.date}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline shell                                                      */
/* ------------------------------------------------------------------ */

export function TimelinePanel({
  onOpenTickets,
}: {
  onOpenTickets: (dayIndex?: number) => void;
}) {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const extendTrip = useStudioStore((state) => state.extendTrip);
  const moveItem = useStudioStore((state) => state.moveItem);
  const focusItemId = useStudioStore((state) => state.focusItemId);
  const clearFocus = useStudioStore((state) => state.clearFocus);
  const routing = useStudioStore((state) => state.routing);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const ticketCount = trip.items.filter((item) => item.kind === "transport").length;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  React.useEffect(() => {
    const container = scrollRef.current;
    const node = container?.querySelector<HTMLElement>(`[data-day="${selectedDay}"]`);
    if (container && node) {
      const left = node.offsetLeft - container.clientWidth / 2 + node.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }, [selectedDay]);

  React.useEffect(() => {
    if (!focusItemId) return;
    const container = scrollRef.current;
    const node = container?.querySelector<HTMLElement>(
      `[data-item-id="${focusItemId}"], [data-hotel-item-id="${focusItemId}"]`,
    );
    if (node && container) {
      const top =
        node.offsetTop -
        container.clientHeight / 2 +
        node.clientHeight / 2;
      const column = node.closest<HTMLElement>("[data-day]");
      const left = column
        ? column.offsetLeft - container.clientWidth / 2 + column.clientWidth / 2
        : 0;
      container.scrollTo({ top: Math.max(0, top), left: Math.max(0, left), behavior: "smooth" });
      node.classList.add("timeline-flash");
      window.setTimeout(() => node.classList.remove("timeline-flash"), 1600);
    }
    clearFocus();
  }, [focusItemId, clearFocus]);

  function onDragEnd(event: DragEndEvent) {
    const activeId = String(event.active.id);
    let overId = event.over ? String(event.over.id) : null;

    // `closestCenter` can occasionally choose the active item itself when the
    // pointer travels across a scrolled column. Resolve the DOM element under
    // the release point as a deterministic fallback (and for cross-day drops).
    const activator = event.activatorEvent as
      | (MouseEvent & { touches?: TouchList })
      | (TouchEvent & { touches?: TouchList })
      | null;
    const point =
      activator && "clientX" in activator
        ? {
            x: activator.clientX + event.delta.x,
            y: activator.clientY + event.delta.y,
          }
        : activator && "touches" in activator && activator.touches?.[0]
          ? {
              x: activator.touches[0].clientX + event.delta.x,
              y: activator.touches[0].clientY + event.delta.y,
            }
          : null;
    if (point) {
      const candidates = [...document.querySelectorAll<HTMLElement>("[data-item-kind]")]
        .filter(
          (element) =>
            element.dataset.itemId !== activeId &&
            !element.closest(".maplibregl-marker"),
        )
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          return {
            element,
            rect,
            distance: Math.hypot(point.x - cx, point.y - cy),
          };
        })
        .filter(
          (entry) =>
            entry.distance < 170 &&
            point.x >= entry.rect.left - 24 &&
            point.x <= entry.rect.right + 24,
        )
        .sort((a, b) => a.distance - b.distance);
      const nearest = candidates[0];
      if (nearest) {
        overId = `item:${nearest.element.dataset.itemId}`;
      } else {
        const dayElement = [...document.querySelectorAll<HTMLElement>("[data-day]")].find(
          (element) => {
            const rect = element.getBoundingClientRect();
            return (
              point.x >= rect.left &&
              point.x <= rect.right &&
              point.y >= rect.top - 24 &&
              point.y <= rect.bottom + 24
            );
          },
        );
        if (dayElement) overId = `day-${dayElement.dataset.day}`;
      }
    }

    if (!overId || overId === activeId) return;
    const state = useStudioStore.getState();
    const item = state.trip.items.find((entry) => entry.id === activeId);
    if (!item) return;

    if (overId.startsWith("day-")) {
      const targetDay = Number(overId.slice(4));
      if (!Number.isFinite(targetDay)) return;
      const target = itemsForDay(state.trip, targetDay).filter(
        (entry) => entry.kind !== "hotel",
      );
      moveItem(activeId, targetDay, target.length);
      toast.success(`已移至 Day ${targetDay + 1}`);
      return;
    }

    const overItemId = overId.startsWith("item:") ? overId.slice(5) : overId;
    const overItem = state.trip.items.find((entry) => entry.id === overItemId);
    if (!overItem) return;
    const targetDay = overItem.dayIndex;
    const targetItems = itemsForDay(state.trip, targetDay).filter(
      (entry) => entry.kind !== "hotel",
    );
    const index = targetItems.findIndex((entry) => entry.id === overItemId);
    if (targetDay === item.dayIndex) {
      const currentIndex = targetItems.findIndex((entry) => entry.id === activeId);
      if (currentIndex === index) return;
    }
    moveItem(activeId, targetDay, index < 0 ? targetItems.length : index);
    if (targetDay !== item.dayIndex) {
      toast.success(`已移至 Day ${targetDay + 1}`);
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5">
            <GripVertical className="h-3.5 w-3.5 text-moss" />
            <span className="eyebrow">Timeline</span>
          </div>
          <h2 className="mt-1 flex items-center gap-2 text-[15px] font-medium">
            多日时间轴
            <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[7.5px] font-normal uppercase tracking-[0.12em] text-muted-foreground">
              多日历编排
            </span>
            <span className="font-mono text-[9px] font-normal text-muted-foreground">
              {trip.days.length} DAYS · {trip.items.length} NODES
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            data-testid="routing-status"
            className={cn(
              "flex h-6 items-center gap-1 rounded-full border px-2 font-mono text-[8px] uppercase tracking-wider",
              routing
                ? "border-clay/25 bg-clay/[0.05] text-clay"
                : "border-moss/25 bg-moss/[0.05] text-moss",
            )}
          >
            <Car className="h-2.5 w-2.5" />
            {routing ? "Routing" : "Route ready"}
          </span>
          <button
            type="button"
            onClick={() => onOpenTickets()}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[10px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
          >
            <ScanLine className="h-3.5 w-3.5" />
            票据 OCR
            {ticketCount ? (
              <span className="rounded bg-muted px-1 font-mono text-[8px]">{ticketCount}</span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={extendTrip}
            className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
            title="延长一天"
            aria-label="延长一天"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <div
          ref={scrollRef}
          data-testid="timeline-board"
          className="thin-scroll flex min-h-0 flex-1 gap-2.5 overflow-x-auto overflow-y-hidden p-3 pb-4"
        >
          {trip.days.map((day) => (
            <DayColumn
              key={`${day.index}-${day.date}`}
              dayIndex={day.index}
              onOpenTickets={onOpenTickets}
            />
          ))}
          <button
            type="button"
            onClick={extendTrip}
            className="grid h-full w-16 shrink-0 place-items-center rounded-xl border border-dashed border-border text-muted-foreground/40 transition-colors hover:border-foreground/20 hover:text-foreground"
            aria-label="延长一天"
          >
            <span className="flex flex-col items-center gap-2">
              <Plus className="h-4 w-4" />
              <span className="writing-vertical font-mono text-[8px] uppercase tracking-widest">
                extend
              </span>
            </span>
          </button>
        </div>
      </DndContext>

      <div className="flex items-center justify-between border-t border-border/70 px-4 py-2">
        <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.13em] text-muted-foreground/60">
          <ImagePlus className="h-3 w-3" />
          拖拽排序 · 跨天移动 · 住宿自动继承
        </span>
        <span className="flex items-center gap-1 font-mono text-[8px] text-muted-foreground/45">
          <BedDouble className="h-3 w-3" />
          hotel inheritance
          <UtensilsCrossed className="ml-2 h-3 w-3" />
          {trip.entities.length} atoms
          <Ticket className="ml-2 h-3 w-3" />
          {ticketCount} tickets
          <Sparkles className="ml-2 h-3 w-3" />
          dnd-kit
        </span>
      </div>
    </section>
  );
}
