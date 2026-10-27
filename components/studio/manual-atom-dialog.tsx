"use client";

import * as React from "react";
import {
  CalendarDays,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  UtensilsCrossed,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import type { AttractionAtom, DestinationAtom, RestaurantAtom } from "@/types/atom";
import {
  AttractionAtomSchema,
  CompleteAtomResponseSchema,
  RestaurantAtomSchema,
} from "@/types/atom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { useStudioStore } from "@/store/studio-store";
import { cn } from "@/lib/utils";

type ItemType = "attraction" | "restaurant";

function Field({
  label,
  className,
  children,
  hint,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Label className="font-mono text-[8px] uppercase tracking-[0.1em]">
          {label}
        </Label>
        {hint ? (
          <span className="text-[8px] text-muted-foreground/55">{hint}</span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function NumberField({
  value,
  onChange,
  step = 1,
  min,
  max,
  testId,
}: {
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  testId?: string;
}) {
  return (
    <Input
      type="number"
      value={Number.isFinite(value) ? value : 0}
      step={step}
      min={min}
      max={max}
      data-testid={testId}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-8 font-mono text-[10px]"
    />
  );
}

function AttractionFields({
  atom,
  patch,
}: {
  atom: AttractionAtom;
  patch: (partial: Partial<AttractionAtom>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Field label="名称" className="col-span-2">
        <Input
          value={atom.name}
          onChange={(event) => patch({ name: event.target.value })}
          className="h-8 text-[11px]"
          data-testid="atom-manual-name-final"
        />
      </Field>
      <Field label="城市">
        <Input
          value={atom.city}
          onChange={(event) => patch({ city: event.target.value })}
          className="h-8 text-[11px]"
        />
      </Field>
      <Field label="分类胶囊">
        <Input
          value={atom.categoryLabel}
          onChange={(event) => patch({ categoryLabel: event.target.value })}
          className="h-8 text-[11px]"
        />
      </Field>
      <Field label="纬度">
        <NumberField
          value={atom.lat}
          step={0.0001}
          min={-90}
          max={90}
          onChange={(value) => patch({ lat: value })}
          testId="atom-manual-lat"
        />
      </Field>
      <Field label="经度">
        <NumberField
          value={atom.lng}
          step={0.0001}
          min={-180}
          max={180}
          onChange={(value) => patch({ lng: value })}
          testId="atom-manual-lng"
        />
      </Field>
      <Field label="一句话总结" className="col-span-2">
        <Textarea
          value={atom.summary}
          onChange={(event) => patch({ summary: event.target.value })}
          className="min-h-[54px] text-[10px]"
          data-testid="atom-manual-summary"
        />
      </Field>
      <Field label="门票与预约">
        <Input
          value={atom.ticketInfo}
          onChange={(event) => patch({ ticketInfo: event.target.value })}
          className="h-8 text-[10px]"
        />
      </Field>
      <Field label="开放时间">
        <Input
          value={atom.openingHours}
          onChange={(event) => patch({ openingHours: event.target.value })}
          className="h-8 text-[10px]"
        />
      </Field>
      <Field label="建议时长（0.5h 步进）">
        <NumberField
          value={atom.durationHours}
          step={0.5}
          min={0.5}
          max={24}
          onChange={(value) => patch({ durationHours: value })}
          testId="atom-manual-duration"
        />
      </Field>
      <Field label="最佳时段">
        <Input
          value={atom.bestTimeToVisit}
          onChange={(event) => patch({ bestTimeToVisit: event.target.value })}
          className="h-8 text-[10px]"
        />
      </Field>
      <Field label="游玩动线" className="col-span-2">
        <Textarea
          value={atom.routeSuggestion}
          onChange={(event) => patch({ routeSuggestion: event.target.value })}
          className="min-h-[48px] text-[10px]"
        />
      </Field>
      <Field label="深度历史背景" className="col-span-2">
        <Textarea
          value={atom.historicalBackground}
          onChange={(event) => patch({ historicalBackground: event.target.value })}
          className="min-h-[80px] text-[10px]"
        />
      </Field>
      <Field label="避坑与注意事项" className="col-span-2">
        <Textarea
          value={atom.precautions}
          onChange={(event) => patch({ precautions: event.target.value })}
          className="min-h-[54px] text-[10px]"
        />
      </Field>
    </div>
  );
}

function RestaurantFields({
  atom,
  patch,
}: {
  atom: RestaurantAtom;
  patch: (partial: Partial<RestaurantAtom>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Field label="名称" className="col-span-2">
        <Input
          value={atom.name}
          onChange={(event) => patch({ name: event.target.value })}
          className="h-8 text-[11px]"
          data-testid="atom-manual-name-final"
        />
      </Field>
      <Field label="城市">
        <Input
          value={atom.city}
          onChange={(event) => patch({ city: event.target.value })}
          className="h-8 text-[11px]"
        />
      </Field>
      <Field label="分类胶囊">
        <Input
          value={atom.categoryLabel}
          onChange={(event) => patch({ categoryLabel: event.target.value })}
          className="h-8 text-[11px]"
        />
      </Field>
      <Field label="纬度">
        <NumberField
          value={atom.lat}
          step={0.0001}
          min={-90}
          max={90}
          onChange={(value) => patch({ lat: value })}
          testId="atom-manual-lat"
        />
      </Field>
      <Field label="经度">
        <NumberField
          value={atom.lng}
          step={0.0001}
          min={-180}
          max={180}
          onChange={(value) => patch({ lng: value })}
          testId="atom-manual-lng"
        />
      </Field>
      <Field label="Google 评分">
        <NumberField
          value={atom.googleRating}
          step={0.1}
          min={0}
          max={5}
          onChange={(value) => patch({ googleRating: value })}
          testId="atom-manual-rating"
        />
      </Field>
      <Field label="综合分 0–100">
        <NumberField
          value={atom.overallScore}
          step={1}
          min={0}
          max={100}
          onChange={(value) => patch({ overallScore: value })}
        />
      </Field>
      <Field label="招牌菜">
        <Input
          value={atom.signatureDish ?? ""}
          onChange={(event) => patch({ signatureDish: event.target.value })}
          className="h-8 text-[10px]"
        />
      </Field>
      <Field label="营业时间">
        <Input
          value={atom.openingHours ?? ""}
          onChange={(event) => patch({ openingHours: event.target.value })}
          className="h-8 text-[10px]"
        />
      </Field>
      <Field label="跨平台口碑总结" className="col-span-2">
        <Textarea
          value={atom.summaryEvaluation}
          onChange={(event) => patch({ summaryEvaluation: event.target.value })}
          className="min-h-[64px] text-[10px]"
          data-testid="atom-manual-summary"
        />
      </Field>
      <div className="col-span-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
        <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground">
          Sentiment tags · 自动统计
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {atom.sentimentTags.map((tag) => (
            <span
              key={`${tag.sentiment}-${tag.tag}`}
              className={cn(
                "rounded px-1.5 py-0.5 text-[8px]",
                tag.sentiment === "positive"
                  ? "bg-moss/10 text-moss"
                  : "bg-clay/10 text-clay",
              )}
            >
              {tag.sentiment === "positive" ? "👍" : "👎"} {tag.tag} {tag.countText}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ManualAtomDialog({
  open,
  onOpenChange,
  defaultDestination,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDestination: string;
  onSave: (atom: DestinationAtom, dayIndex?: number) => void;
}) {
  const trip = useStudioStore((state) => state.trip);
  const [itemType, setItemType] = React.useState<ItemType>("attraction");
  const [name, setName] = React.useState("");
  const [destination, setDestination] = React.useState(defaultDestination);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [atom, setAtom] = React.useState<DestinationAtom | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [dayIndex, setDayIndex] = React.useState<number>(0);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setAtom(null);
    setError(null);
    setNotice(null);
    setDestination((current) => current || defaultDestination || trip.destination);
    setDayIndex((current) =>
      Math.min(current, Math.max(0, trip.days.length - 1)),
    );
  }, [open, defaultDestination, trip.destination, trip.days.length]);

  function patch(partial: Partial<AttractionAtom> | Partial<RestaurantAtom>) {
    setAtom((current) => (current ? ({ ...current, ...partial } as DestinationAtom) : current));
    setNotice(null);
  }

  async function complete() {
    if (name.trim().length < 1) {
      setError("请先输入景点或餐厅名称");
      return;
    }
    if (destination.trim().length < 1) {
      setError("请填写目的地 / 城市");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/atoms/complete-single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          destination: destination.trim(),
          itemType,
        }),
      });
      const raw = (await response.json()) as unknown;
      if (!response.ok) {
        const message =
          raw && typeof raw === "object" && "error" in raw
            ? String((raw as { error?: unknown }).error ?? "补全失败")
            : "补全失败";
        throw new Error(message);
      }
      const parsed = CompleteAtomResponseSchema.parse(raw);
      if (parsed.atom.kind !== itemType) {
        throw new Error("服务端返回的原子类型与请求不一致");
      }
      setAtom(parsed.atom);
      setNotice(parsed.notice ?? null);
      setName(parsed.atom.name);
      toast.success(
        parsed.source === "ai" ? "AI 补全完成" : "离线档案补全完成",
        { description: parsed.notice },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "补全失败";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function save(importToDay?: number) {
    if (!atom) return;
    const normalised =
      atom.kind === "attraction"
        ? {
            ...atom,
            durationHours:
              Math.round(Math.max(0.5, atom.durationHours) * 2) / 2,
          }
        : atom;
    const parsed =
      normalised.kind === "attraction"
        ? AttractionAtomSchema.safeParse(normalised)
        : RestaurantAtomSchema.safeParse(normalised);
    if (!parsed.success) {
      const message = parsed.error.issues
        .slice(0, 2)
        .map((issue) => `${issue.path.join(".") || "字段"}: ${issue.message}`)
        .join("；");
      setError(`字段校验失败：${message}`);
      toast.error("还有字段不合法，请检查后再保存");
      return;
    }
    onSave(parsed.data, importToDay);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[720px] flex-col gap-0 overflow-hidden p-0"
        data-testid="atom-manual-dialog"
      >
        <DialogHeader className="border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-clay/20 bg-clay/[0.07] text-clay">
              <Wand2 className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-[16px]">手动添加并 AI 补全</DialogTitle>
              <DialogDescription className="mt-0.5 text-[10.5px]">
                输入一个名字，调用 AI + Nominatim 补全坐标、门票 / 口碑等字段；补全后可微调再入库。
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {!atom ? (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="atom-manual-type-attraction"
                  onClick={() => setItemType("attraction")}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-md border px-3 text-[10px] transition-colors",
                    itemType === "attraction"
                      ? "border-foreground/20 bg-foreground text-background"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <MapPin className="h-3 w-3" />
                  景点
                </button>
                <button
                  type="button"
                  data-testid="atom-manual-type-restaurant"
                  onClick={() => setItemType("restaurant")}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-md border px-3 text-[10px] transition-colors",
                    itemType === "restaurant"
                      ? "border-foreground/20 bg-foreground text-background"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <UtensilsCrossed className="h-3 w-3" />
                  餐厅
                </button>
              </div>
              <Field
                label="地点名称"
                hint={itemType === "restaurant" ? "如 Seven Hills Restaurant" : "如 圣索菲亚大教堂"}
              >
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={
                    itemType === "restaurant"
                      ? "输入餐厅名，如 Seven Hills Restaurant"
                      : "输入景点名，如 圣索菲亚大教堂"
                  }
                  className="h-9 text-[11px]"
                  data-testid="atom-manual-name"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void complete();
                  }}
                />
              </Field>
              <Field label="目的地 / 城市" hint="用于消歧与坐标校准">
                <Input
                  value={destination}
                  onChange={(event) => setDestination(event.target.value)}
                  placeholder="如 土耳其 伊斯坦布尔"
                  className="h-9 text-[11px]"
                  data-testid="atom-manual-destination"
                />
              </Field>
              <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-[9px] leading-relaxed text-muted-foreground">
                <Sparkles className="mr-1 inline h-2.5 w-2.5 text-clay" />
                未配置 LLM_API_KEY 时，会优先从 4 国离线精品档案匹配；匹配不到则返回可编辑骨架，仍可正常入库与导入日程。
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-moss/20 bg-moss/[0.05] px-3 py-2">
                <Sparkles className="h-3 w-3 text-moss" />
                <span className="text-[10px] text-moss">
                  已补全 · 所有字段可继续微调
                </span>
                {notice ? (
                  <span className="ml-auto text-[8px] text-muted-foreground">
                    {notice}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAtom(null)}
                  className="ml-auto rounded border border-border px-2 py-0.5 text-[8px] text-muted-foreground hover:text-foreground"
                >
                  重新开始
                </button>
              </div>
              {atom.kind === "attraction" ? (
                <AttractionFields atom={atom} patch={patch} />
              ) : (
                <RestaurantFields atom={atom} patch={patch} />
              )}
            </div>
          )}

          {error ? (
            <div className="mt-3 rounded-lg border border-clay/25 bg-clay/[0.06] px-3 py-2 text-[10px] leading-relaxed text-clay">
              {error}
            </div>
          ) : null}
        </div>

        <DialogFooter className="items-center border-t border-border px-5 py-3 sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground/55 sm:block">
              complete-single · nominatim
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            {!atom ? (
              <Button
                type="button"
                variant="clay"
                size="sm"
                className="h-8 gap-1.5 text-[10px]"
                loading={busy}
                onClick={() => void complete()}
                data-testid="atom-manual-complete"
              >
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {busy ? "补全中…" : "✨ AI 自动补全字段"}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-[10px]"
                  onClick={() => save()}
                  data-testid="atom-manual-save"
                >
                  <Plus className="h-3 w-3" />
                  存入素材库
                </Button>
                <div className="flex h-8 items-center gap-1 rounded-lg border border-clay/25 bg-clay/[0.05] pl-2">
                  <CalendarDays className="h-3 w-3 text-clay" />
                  <select
                    value={dayIndex}
                    onChange={(event) => setDayIndex(Number(event.target.value))}
                    className="h-full bg-transparent font-mono text-[9px] text-clay outline-none"
                    data-testid="atom-manual-day"
                    aria-label="导入日期"
                  >
                    {trip.days.map((day) => (
                      <option key={day.index} value={day.index}>
                        Day {day.index + 1}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => save(dayIndex)}
                    className="h-full rounded-r-lg bg-clay px-2 text-[9px] text-white"
                    data-testid="atom-manual-save-import"
                  >
                    存入并导入
                  </button>
                </div>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
