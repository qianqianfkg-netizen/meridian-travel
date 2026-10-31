"use client";

import * as React from "react";
import {
  ArrowUpRight,
  Check,
  Cpu,
  Hotel,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  UtensilsCrossed,
  Wand2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type { GeoEntity } from "@/types/schema";
import type { AiResearchHit } from "@/types/ai";
import {
  AtomsResponseSchema,
  CompleteSingleResponseSchema,
  type AiEngineStatus,
} from "@/types/ai";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { SafeImage } from "@/components/ui/safe-image";
import { useAi } from "@/components/providers/ai-provider";
import { useStudioStore } from "@/store/studio-store";
import { cn } from "@/lib/utils";

type TabId = "attraction" | "restaurant" | "single";
type ResultMeta = {
  source: "ai" | "mock";
  notice?: string;
  elapsedMs?: number;
  research?: AiResearchHit[];
};

function EnginePill({ status, loading }: { status: AiEngineStatus | null; loading: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em]",
        status?.configured
          ? "border-moss/25 bg-moss/[0.06] text-moss"
          : "border-amber-500/20 bg-amber-500/[0.05] text-amber-700 dark:text-amber-400",
      )}
    >
      {loading ? (
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
      ) : status?.configured ? (
        <Zap className="h-2.5 w-2.5" />
      ) : (
        <Cpu className="h-2.5 w-2.5" />
      )}
      {loading ? "AI…" : status?.configured ? "AI 实时" : "演示生成"}
    </span>
  );
}

function ResultCard({
  entity,
  onAdd,
}: {
  entity: GeoEntity;
  onAdd: () => void;
}) {
  const negative = entity.negativeTags ?? [];
  const positive = entity.positiveTags ?? [];
  const neutral = entity.neutralTags ?? [];
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <div className="relative h-28">
        <SafeImage
          src={entity.image}
          fallback="/art/kyoto-alt.svg"
          alt={entity.name}
          width={500}
          containerClassName="absolute inset-0"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium">{entity.name}</p>
            <p className="mt-0.5 truncate font-mono text-[8px] uppercase tracking-[0.1em] text-white/55">
              {entity.city} · {entity.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onAdd}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/20 bg-black/30 text-white/80 backdrop-blur transition-colors hover:bg-black/50 hover:text-white"
            aria-label={`加入 ${entity.name}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {entity.rating ? (
            <span className="inline-flex items-center gap-0.5 font-mono text-[8px] text-amber-600">
              <Star className="h-2.5 w-2.5 fill-current" />
              {entity.rating.toFixed(1)}
            </span>
          ) : null}
          {entity.priceLevel ? (
            <span className="font-mono text-[8px] text-muted-foreground">
              {entity.priceLevel}
            </span>
          ) : null}
          {entity.durationMin ? (
            <span className="font-mono text-[8px] text-muted-foreground">
              {entity.durationMin}m
            </span>
          ) : null}
          <Badge variant="outline" className="h-4 px-1.5 font-mono text-[7px]">
            {entity.source === "ai" ? "AI" : "DEMO"}
          </Badge>
        </div>
        <p className="line-clamp-3 text-[10px] leading-relaxed text-muted-foreground">
          {entity.description}
        </p>
        {entity.bestTime ? (
          <p className="text-[9px] leading-relaxed text-foreground/70">
            <span className="font-mono text-[7px] uppercase tracking-wider text-clay">
              Best time
            </span>{" "}
            {entity.bestTime}
          </p>
        ) : null}
        {entity.routeTip ? (
          <p className="text-[9px] leading-relaxed text-foreground/60">
            <span className="font-mono text-[7px] uppercase tracking-wider text-moss">
              Route
            </span>{" "}
            {entity.routeTip}
          </p>
        ) : null}
        {positive.length || negative.length ? (
          <div className="flex flex-wrap items-center gap-1">
            {positive.length ? (
              <span className="font-mono text-[7px] uppercase tracking-wider text-moss">
                +{entity.positiveCount ?? positive.length}
              </span>
            ) : null}
            {positive.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded bg-moss/[0.08] px-1.5 py-0.5 text-[8px] text-moss"
              >
                + {tag}
              </span>
            ))}
            {negative.length ? (
              <span className="ml-1 font-mono text-[7px] uppercase tracking-wider text-clay">
                −{entity.negativeCount ?? negative.length}
              </span>
            ) : null}
            {negative.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded bg-clay/[0.08] px-1.5 py-0.5 text-[8px] text-clay"
              >
                − {tag}
              </span>
            ))}
            {neutral.slice(0, 1).map((tag) => (
              <span
                key={tag}
                className="rounded bg-muted px-1.5 py-0.5 text-[8px] text-muted-foreground"
              >
                · {tag}
              </span>
            ))}
          </div>
        ) : entity.tags.length ? (
          <div className="flex flex-wrap gap-1">
            {entity.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded bg-muted px-1.5 py-0.5 text-[8px] text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AiAtomsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trip = useStudioStore((state) => state.trip);
  const addEntities = useStudioStore((state) => state.addEntities);
  const { status, loading } = useAi();
  const [tab, setTab] = React.useState<TabId>("attraction");
  const [destination, setDestination] = React.useState(trip.destination);
  const [country, setCountry] = React.useState(trip.country);
  const [theme, setTheme] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [count, setCount] = React.useState(4);
  const [singleKind, setSingleKind] = React.useState<
    "attraction" | "restaurant" | "hotel"
  >("attraction");
  const [singleName, setSingleName] = React.useState("");
  const [singleCity, setSingleCity] = React.useState(trip.destination);
  const [singleCountry, setSingleCountry] = React.useState(trip.country);
  const [singleContext, setSingleContext] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<GeoEntity[]>([]);
  const [meta, setMeta] = React.useState<ResultMeta | null>(null);
  const [adding, setAdding] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setResult([]);
    setMeta(null);
    setDestination((current) => current || trip.destination);
    setCountry((current) => current || trip.country);
    setSingleCity((current) => current || trip.destination);
    setSingleCountry((current) => current || trip.country);
  }, [open, trip.destination, trip.country]);

  async function generate() {
    setBusy(true);
    setError(null);
    setResult([]);
    setMeta(null);
    try {
      if (tab === "single") {
        if (singleName.trim().length < 2) {
          throw new Error("请输入要补全的地点名");
        }
        let response: Response;
        try {
          response = await fetch("/api/atoms/complete-single", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: singleKind,
              name: singleName.trim(),
              city: singleCity.trim() || undefined,
              country: singleCountry.trim() || undefined,
              context: singleContext.trim() || undefined,
            }),
          });
        } catch (networkError) {
          throw new Error(
            `[Network] 无法连接补全接口：${
              networkError instanceof Error ? networkError.message : "网络异常"
            }`,
          );
        }
        const bodyText = await response.text().catch(() => "");
        let raw: unknown = null;
        try {
          raw = bodyText ? JSON.parse(bodyText) : null;
        } catch {
          raw = null;
        }
        if (!response.ok) throw new Error(readError(raw, response.status));
        if (raw === null) {
          throw new Error(
            `[JSON Parse] 服务端返回非 JSON（HTTP ${response.status}）`,
          );
        }
        const parsed = CompleteSingleResponseSchema.parse(raw);
        setResult([parsed.entity]);
        setMeta(parsed);
        toast.success(
          parsed.source === "ai" ? "AI 补全完成" : "演示补全完成",
          { description: parsed.notice },
        );
      } else {
        if (destination.trim().length < 2) {
          throw new Error("请输入目的地");
        }
        const endpoint =
          tab === "attraction" ? "/api/atoms/attractions" : "/api/atoms/restaurants";
        let response: Response;
        try {
          response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              destination: destination.trim(),
              country: country.trim() || undefined,
              theme: theme.trim() || undefined,
              notes: notes.trim() || undefined,
              count,
            }),
          });
        } catch (networkError) {
          throw new Error(
            `[Network] 无法连接生成接口：${
              networkError instanceof Error ? networkError.message : "网络异常"
            }`,
          );
        }
        const bodyText = await response.text().catch(() => "");
        let raw: unknown = null;
        try {
          raw = bodyText ? JSON.parse(bodyText) : null;
        } catch {
          raw = null;
        }
        if (!response.ok) throw new Error(readError(raw, response.status));
        if (raw === null) {
          throw new Error(
            `[JSON Parse] 服务端返回非 JSON（HTTP ${response.status}）`,
          );
        }
        const parsed = AtomsResponseSchema.parse(raw);
        setResult(parsed.entities);
        setMeta(parsed);
        toast.success(
          parsed.source === "ai" ? "AI 素材已生成" : "演示素材已生成",
          { description: parsed.notice },
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "生成失败";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function addAll() {
    if (!result.length) return;
    setAdding(true);
    const added = addEntities(result);
    setAdding(false);
    if (!added) {
      toast.message("这些素材已经在库中");
      return;
    }
    toast.success(`已加入 ${added} 个素材`, {
      description: "在左侧素材库中拖入时间轴即可排程。",
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[900px] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-clay/20 bg-clay/[0.07] text-clay">
              <Wand2 className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-[17px]">AI 素材猎手</DialogTitle>
              <DialogDescription className="mt-0.5 text-[11px]">
                用一句话、一个主题或一篇攻略，生成可拖入时间轴的真实结构化素材。
              </DialogDescription>
            </div>
            <div className="ml-auto mr-6">
              <EnginePill status={status} loading={loading} />
            </div>
          </div>
        </DialogHeader>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="attraction" className="gap-1.5">
                <MapPin className="h-3 w-3" /> 景点
              </TabsTrigger>
              <TabsTrigger value="restaurant" className="gap-1.5">
                <UtensilsCrossed className="h-3 w-3" /> 餐厅
              </TabsTrigger>
              <TabsTrigger value="single" className="gap-1.5">
                <Hotel className="h-3 w-3" /> 补全单个
              </TabsTrigger>
            </TabsList>

            <TabsContent value="attraction" className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_90px]">
                <Field label="目的地 / 主题">
                  <Input
                    value={destination}
                    onChange={(event) => setDestination(event.target.value)}
                    placeholder="如：利马 / 塞伦盖蒂"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="国家 / 地区">
                  <Input
                    value={country}
                    onChange={(event) => setCountry(event.target.value)}
                    placeholder="如：秘鲁"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="数量">
                  <select
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value))}
                    className="h-9 w-full rounded-lg border border-input bg-card/60 px-2 text-[11px] outline-none"
                  >
                    {[3, 4, 5, 6].map((value) => (
                      <option key={value} value={value}>
                        {value} 个
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="主题偏好">
                <Input
                  value={theme}
                  onChange={(event) => setTheme(event.target.value)}
                  placeholder="如：清晨、建筑、动物大迁徙、亲子、雨天备选…"
                  className="h-9 text-[11px]"
                />
              </Field>
              <Field label="粘贴攻略 / 补充上下文（可选）">
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="可以把小红书/马蜂窝/官方攻略长文粘贴进来，AI 会先拆解再生成原子卡。"
                  className="thin-scroll min-h-[92px] w-full resize-y rounded-lg border border-input bg-muted/20 p-3 text-[11px] leading-relaxed outline-none placeholder:text-muted-foreground/45 focus:border-foreground/25"
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground/50">
                    Try
                  </span>
                  {(
                    [
                      ["利马", "秘鲁", "城市与美食"],
                      ["琅勃拉邦", "老挝", "清晨布施与河畔"],
                      ["塞伦盖蒂", "坦桑尼亚", "动物大迁徙"],
                    ] as const
                  ).map(([place, nation, idea]) => (
                    <button
                      key={place}
                      type="button"
                      onClick={() => {
                        setDestination(place);
                        setCountry(nation);
                        setTheme(idea);
                      }}
                      className="rounded-full border border-border/70 px-2 py-0.5 text-[8px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
                    >
                      {place}
                    </button>
                  ))}
                </div>
                <GenerateButton tab={tab} busy={busy} onClick={() => void generate()} />
              </div>
            </TabsContent>

            <TabsContent value="restaurant" className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_90px]">
                <Field label="目的地">
                  <Input
                    value={destination}
                    onChange={(event) => setDestination(event.target.value)}
                    placeholder="如：利马 / 马拉喀什"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="国家 / 地区">
                  <Input
                    value={country}
                    onChange={(event) => setCountry(event.target.value)}
                    placeholder="如：秘鲁"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="数量">
                  <select
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value))}
                    className="h-9 w-full rounded-lg border border-input bg-card/60 px-2 text-[11px] outline-none"
                  >
                    {[3, 4, 5, 6].map((value) => (
                      <option key={value} value={value}>
                        {value} 个
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="想吃什么 / 场景">
                <Input
                  value={theme}
                  onChange={(event) => setTheme(event.target.value)}
                  placeholder="如：本地人午餐、海鲜、咖啡、约会晚餐…"
                  className="h-9 text-[11px]"
                />
              </Field>
              <Field label="粘贴评价 / 攻略（可选）">
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="粘贴 Google Maps / 大众点评评价片段，AI 会拆成正向、负向、中性标签。"
                  className="thin-scroll min-h-[92px] w-full resize-y rounded-lg border border-input bg-muted/20 p-3 text-[11px] leading-relaxed outline-none placeholder:text-muted-foreground/45 focus:border-foreground/25"
                />
              </Field>
              <div className="flex items-center justify-end pt-1">
                <GenerateButton tab={tab} busy={busy} onClick={() => void generate()} />
              </div>
            </TabsContent>

            <TabsContent value="single" className="mt-4 space-y-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["attraction", "景点", MapPin],
                    ["restaurant", "餐厅", UtensilsCrossed],
                    ["hotel", "酒店", Hotel],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSingleKind(value)}
                    className={cn(
                      "flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[10px] transition-colors",
                      singleKind === value
                        ? "border-foreground/20 bg-foreground text-background"
                        : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="地点名称" className="sm:col-span-2">
                  <Input
                    value={singleName}
                    onChange={(event) => setSingleName(event.target.value)}
                    placeholder="如：Maido / 马丘比丘 / Ace Hotel Kyoto"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="城市">
                  <Input
                    value={singleCity}
                    onChange={(event) => setSingleCity(event.target.value)}
                    placeholder="如：利马"
                    className="h-9 text-[11px]"
                  />
                </Field>
                <Field label="国家">
                  <Input
                    value={singleCountry}
                    onChange={(event) => setSingleCountry(event.target.value)}
                    placeholder="如：秘鲁"
                    className="h-9 text-[11px]"
                  />
                </Field>
              </div>
              <Field label="补充信息（可选）">
                <textarea
                  value={singleContext}
                  onChange={(event) => setSingleContext(event.target.value)}
                  placeholder="粘贴官网介绍、地址、评价或你的记忆。"
                  className="thin-scroll min-h-[80px] w-full resize-y rounded-lg border border-input bg-muted/20 p-3 text-[11px] leading-relaxed outline-none placeholder:text-muted-foreground/45 focus:border-foreground/25"
                />
              </Field>
              <div className="flex items-center justify-end">
                <GenerateButton tab={tab} busy={busy} onClick={() => void generate()} />
              </div>
            </TabsContent>
          </Tabs>

          {error ? (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
              {error}
            </div>
          ) : null}

          {result.length ? (
            <div className="mt-6 border-t border-border pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] font-medium">生成结果</p>
                  <Badge
                    variant={meta?.source === "ai" ? "moss" : "outline"}
                    className="font-mono text-[8px]"
                  >
                    {meta?.source === "ai" ? "AI REAL-TIME" : "DEMO"}
                  </Badge>
                  {meta?.elapsedMs ? (
                    <span className="font-mono text-[8px] text-muted-foreground/60">
                      {(meta.elapsedMs / 1000).toFixed(1)}s
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[9px] text-muted-foreground">
                    {meta?.notice}
                  </span>
                  {meta?.research?.slice(0, 3).map((hit) => (
                    <a
                      key={hit.url}
                      href={hit.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[8px] text-sky hover:underline"
                    >
                      {hit.title.slice(0, 20)}
                    </a>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {result.map((entity) => (
                  <ResultCard
                    key={entity.id}
                    entity={entity}
                    onAdd={() => {
                      const added = addEntities([entity]);
                      if (added) {
                        toast.success(`${entity.name} 已加入素材库`);
                      } else {
                        toast.message("这个素材已在库中");
                      }
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="items-center border-t border-border px-6 py-3 sm:justify-between">
          <p className="hidden items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground/50 sm:flex">
            <Search className="h-2.5 w-2.5" />
            {status?.tavily ? "Tavily + LLM" : "LLM knowledge / demo"}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="clay"
              size="sm"
              className="gap-1.5"
              loading={adding}
              disabled={!result.length}
              onClick={addAll}
            >
              <Plus className="h-3.5 w-3.5" />
              加入素材库{result.length ? ` (${result.length})` : ""}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GenerateButton({
  tab,
  busy,
  onClick,
}: {
  tab: TabId;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="clay"
      size="sm"
      className="h-8 gap-1.5 text-[10px]"
      loading={busy}
      onClick={onClick}
    >
      <Sparkles className="h-3 w-3" />
      {busy
        ? "生成中"
        : tab === "single"
          ? "AI 补全"
          : tab === "restaurant"
            ? "生成餐厅"
            : "生成景点"}
    </Button>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label className="font-mono text-[8px] uppercase tracking-[0.12em]">
        {label}
      </Label>
      {children}
    </div>
  );
}

function readError(raw: unknown, status?: number) {
  const record =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  const code = record?.code ? String(record.code) : "";
  const stage = record?.stage ? String(record.stage) : "";
  const detail =
    record?.error ? String(record.error) : (status ? `生成失败` : "生成失败");
  const prefix = [
    status ? `[HTTP ${status}]` : "",
    code ? `[${code}]` : "",
    stage ? `· ${stage}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return prefix ? `${prefix} ${detail}` : detail;
}
