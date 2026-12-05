"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Copy,
  MapPin,
  RefreshCw,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import type { CountryBriefing, IconicHighlight } from "@/types/schema";
import type { AiResearchHit } from "@/types/ai";
import { CountryBriefingResponseSchema } from "@/types/ai";
import { useAi } from "@/components/providers/ai-provider";
import { Badge } from "@/components/ui/badge";
import { BriefingPills } from "@/components/briefing/pill-bar";
import {
  DualClock,
  FoodsCard,
  FxConverter,
  PracticalCard,
  TabooCard,
} from "@/components/briefing/live-widgets";
import { BriefingReader } from "@/components/briefing/reader";
import { IconicHighlights } from "@/components/briefing/iconic-highlights";
import {
  TripBuilderDialog,
  type TripBuilderSelection,
} from "@/components/briefing/trip-builder-dialog";
import {
  archiveBriefings,
  briefingCover,
  flagEmoji,
  isArchiveBriefing,
} from "@/lib/briefings";
import { bindTripStore, useTripStore } from "@/store/useTripStore";
import { syncDossierCountries } from "@/lib/briefing-sync";
import { normaliseCountryKey } from "@/lib/briefings";
import { cn } from "@/lib/utils";

type GenerationMeta = {
  countryCode: string;
  source: "ai" | "cache" | "archive";
  cached: boolean;
  notice?: string;
  research?: AiResearchHit[];
  elapsedMs?: number;
};

const PROGRESS_STEPS = [
  "正在核对国家名与时区…",
  "正在翻阅政经档案与历史脉络…",
  "正在检索签证、汇率与当地禁忌…",
  "正在把长文排成杂志版式…",
];

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function formatRate(rate: number) {
  if (!Number.isFinite(rate)) return "—";
  if (rate >= 100) return rate.toFixed(0);
  if (rate >= 1) return rate.toFixed(2);
  return rate.toFixed(4);
}

function derivedStats(briefing: CountryBriefing) {
  if (briefing.heroStats && briefing.heroStats.length >= 4) {
    return briefing.heroStats.slice(0, 4);
  }
  if (briefing.stats?.length) {
    return briefing.stats.slice(0, 4).map((stat) => ({
      label: stat.label,
      value: stat.value,
      detail: stat.note ?? "",
    }));
  }
  return [
    {
      label: "货币",
      value: briefing.currencyCode,
      detail: "1 单位 ≈ ¥" + formatRate(briefing.exchangeRateToCNY),
    },
    {
      label: "时区",
      value: briefing.timezone.split("/").at(-1)?.replace(/_/g, " ") ?? "UTC",
      detail: briefing.timezone,
    },
    {
      label: "禁忌",
      value: `${briefing.customsAndTaboos.length} 条`,
      detail: "行前必读",
    },
    {
      label: "美食",
      value: `${briefing.signatureFoods.length} 道`,
      detail: "当地图鉴",
    },
  ];
}

export function BriefingClient({ initialCode }: { initialCode?: string }) {
  const router = useRouter();
  const { status: aiStatus } = useAi();
  const briefings = useTripStore((state) => state.briefings);
  const dossierCountries = useTripStore((state) => state.dossierCountries);
  const activeId = useTripStore((state) => state.activeBriefingId);
  const hydrated = useTripStore((state) => state.hydrated);
  const setActiveBriefing = useTripStore((state) => state.setActiveBriefing);
  const addBriefing = useTripStore((state) => state.addBriefing);
  const patchBriefing = useTripStore((state) => state.patchBriefing);
  const removeBriefing = useTripStore((state) => state.removeBriefing);
  const ensureDossierCountry = useTripStore(
    (state) => state.ensureDossierCountry,
  );
  const removeDossierCountry = useTripStore(
    (state) => state.removeDossierCountry,
  );
  const beginTripFromBriefing = useTripStore(
    (state) => state.beginTripFromBriefing,
  );

  const [generating, setGenerating] = React.useState(false);
  const [foodsRefreshing, setFoodsRefreshing] = React.useState(false);
  const [progress, setProgress] = React.useState(PROGRESS_STEPS[0]!);
  const [meta, setMeta] = React.useState<GenerationMeta | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [imageFailed, setImageFailed] = React.useState<Record<string, boolean>>(
    {},
  );
  const [today, setToday] = React.useState("");
  const [tripDialogOpen, setTripDialogOpen] = React.useState(false);
  const heroImageRef = React.useRef<HTMLImageElement>(null);
  const deepLinkApplied = React.useRef<string | null>(null);

  // Restore localStorage after mount (SSR stays deterministic) and keep tabs
  // in sync. The globe album never touches this store.
  React.useEffect(() => bindTripStore(), []);

  React.useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
      }).format(new Date()),
    );
  }, []);

  const active = React.useMemo<CountryBriefing>(() => {
    return (
      briefings.find((briefing) => briefing.id === activeId) ??
      briefings[0] ??
      archiveBriefings[0]!
    );
  }, [briefings, activeId]);

  /**
   * Fallback that survives pre-hydration image failures: if the browser has
   * already finished the request before React attaches `onError`, the event
   * is lost. Checking `complete && naturalWidth === 0` after mount catches
   * offline / blocked Wikimedia requests and swaps in the local SVG.
   */
  React.useEffect(() => {
    const image = heroImageRef.current;
    if (image && image.complete && image.naturalWidth === 0) {
      setImageFailed((previous) =>
        previous[active.countryCode]
          ? previous
          : { ...previous, [active.countryCode]: true },
      );
    }
  }, [active.countryCode, active.heroImage, active.image]);

  // A `?c=XX` deep link wins exactly once after hydration. Do not re-apply
  // it when the reader later switches countries, otherwise the URL param
  // would pin the page to its initial country forever.
  React.useEffect(() => {
    if (!hydrated) return;
    const code = initialCode?.trim().toUpperCase();
    if (!code || deepLinkApplied.current === code) return;
    const match = briefings.find((briefing) => briefing.countryCode === code);
    if (!match) return;
    deepLinkApplied.current = code;
    if (match.id !== activeId) setActiveBriefing(match.id);
  }, [hydrated, initialCode, briefings, activeId, setActiveBriefing]);

  // Keep the URL shareable without adding history entries.
  React.useEffect(() => {
    if (typeof window === "undefined" || !hydrated) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("c") !== active.countryCode) {
      url.searchParams.set("c", active.countryCode);
      window.history.replaceState({}, "", url);
    }
  }, [active.countryCode, hydrated]);

  function changeCountry(briefing: CountryBriefing) {
    setActiveBriefing(briefing.id);
    setError(null);
    setMeta(null);
    if (window.scrollY > 420) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function removeCountry(briefing: CountryBriefing) {
    const removed = removeBriefing(briefing.id);
    if (!removed) {
      toast.message("至少保留一个国家档案");
      return;
    }
    if (briefing.id === active.id) setMeta(null);
    toast.success(`已从书架移除 ${briefing.countryName}`);
  }

  async function addCountry(query: string, forceRefresh = false) {
    if (generating) return false;
    setGenerating(true);
    setError(null);
    setProgress(PROGRESS_STEPS[0]!);
    let step = 0;
    const timer = window.setInterval(() => {
      step = (step + 1) % PROGRESS_STEPS.length;
      setProgress(PROGRESS_STEPS[step]!);
    }, 1500);
    const started = Date.now();

    try {
      const controller = new AbortController();
      const clientTimeout = window.setTimeout(() => controller.abort(), 70_000);
      let response: Response;
      try {
        response = await fetch("/api/briefing", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Opt into the heartbeat + final-JSON streaming response so the
            // gateway never sees a silent connection for 20+ seconds.
            "x-meridian-stream": "1",
          },
          body: JSON.stringify({ countryName: query, forceRefresh }),
          signal: controller.signal,
        });
      } catch (networkError) {
        if (
          networkError instanceof DOMException &&
          networkError.name === "AbortError"
        ) {
          throw new Error(
            "[Timeout] 等待超过 70s：Vercel 函数上限为 60s，请稍后重试。",
          );
        }
        throw new Error(
          `[Network] 无法连接生成接口：${
            networkError instanceof Error ? networkError.message : "网络异常"
          }`,
        );
      } finally {
        window.clearTimeout(clientTimeout);
      }

      const text = await response.text().catch(() => "");
      const trimmed = text.trim();
      let raw: unknown = null;
      if (trimmed) {
        try {
          raw = JSON.parse(trimmed);
        } catch {
          // Streaming responses prefix the payload with heartbeat newlines;
          // as a belt-and-braces fallback extract the outermost JSON object.
          const start = trimmed.indexOf("{");
          const end = trimmed.lastIndexOf("}");
          if (start !== -1 && end > start) {
            try {
              raw = JSON.parse(trimmed.slice(start, end + 1));
            } catch {
              raw = null;
            }
          }
        }
      }
      if (!response.ok) {
        const record =
          raw && typeof raw === "object"
            ? (raw as Record<string, unknown>)
            : null;
        const code = record?.code ? String(record.code) : "";
        const stage = record?.stage ? String(record.stage) : "";
        const detail =
          (record?.error ? String(record.error) : "") ||
          text.slice(0, 160) ||
          response.statusText ||
          "生成失败";
        const prefix = [
          `[HTTP ${response.status}]`,
          code ? `[${code}]` : "",
          stage ? `· ${stage}` : "",
        ]
          .filter(Boolean)
          .join(" ");
        throw new Error(`${prefix} ${detail}`);
      }
      if (raw === null) {
        throw new Error(
          `[JSON Parse] 服务端返回了非 JSON 响应（HTTP ${response.status}），请查看 Vercel 函数日志。`,
        );
      }
      // Streaming responses always carry HTTP 200; generation failures are
      // encoded in the final JSON payload instead of the status code.
      if (
        typeof raw === "object" &&
        !Array.isArray(raw) &&
        "error" in (raw as Record<string, unknown>)
      ) {
        const record = raw as Record<string, unknown>;
        const httpStatus = record.httpStatus ?? response.status;
        const code = record.code ? String(record.code) : "";
        const stage = record.stage ? String(record.stage) : "";
        const detail = String(record.error ?? "生成失败");
        const prefix = [
          `[HTTP ${httpStatus}]`,
          code ? `[${code}]` : "",
          stage ? `· ${stage}` : "",
        ]
          .filter(Boolean)
          .join(" ");
        throw new Error(`${prefix} ${detail}`);
      }
      // Let the progress copy breathe for a beat on cache/archive hits.
      await wait(Math.max(0, 420 - (Date.now() - started)));
      const parsed = (() => {
        try {
          return CountryBriefingResponseSchema.parse(raw);
        } catch (parseError) {
          throw new Error(
            `[JSON Parse] 服务端响应结构校验失败：${
              parseError instanceof Error ? parseError.message : "字段不匹配"
            }`,
          );
        }
      })();
      addBriefing(parsed.briefing);
      setMeta({
        countryCode: parsed.briefing.countryCode,
        source: parsed.source,
        cached: parsed.cached,
        notice: parsed.notice,
        research: parsed.research,
        elapsedMs: parsed.elapsedMs,
      });
      toast.success(
        parsed.source === "ai"
          ? `「${parsed.briefing.countryName}」实时风物志已生成`
          : parsed.source === "cache"
            ? `「${parsed.briefing.countryName}」命中缓存，秒开`
            : `「${parsed.briefing.countryName}」离线档案已上架`,
        {
          description:
            parsed.notice ??
            `约 ${parsed.briefing.deepDive.currentStatus.length} 字 · 深度速写`,
        },
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "生成失败，请稍后重试";
      setError(message);
      toast.error(message);
      return false;
    } finally {
      window.clearInterval(timer);
      setGenerating(false);
      setProgress(PROGRESS_STEPS[0]!);
    }
  }

  /** Re-generate only the food gallery (keeps the rest of the dossier). */
  async function refreshFoods() {
    if (foodsRefreshing) return;
    const targetId = active.id;
    setFoodsRefreshing(true);
    try {
      const response = await fetch("/api/briefing/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countryName: active.countryName }),
      });
      const raw = (await response.json().catch(() => null)) as unknown;
      if (!response.ok) {
        const record =
          raw && typeof raw === "object"
            ? (raw as Record<string, unknown>)
            : null;
        throw new Error(
          record?.error ? String(record.error) : `HTTP ${response.status}`,
        );
      }
      const record =
        raw && typeof raw === "object"
          ? (raw as Record<string, unknown>)
          : null;
      const list = Array.isArray(record?.signatureFoods)
        ? record.signatureFoods
        : [];
      const foods = list
        .map((item) => {
          const entry =
            item && typeof item === "object"
              ? (item as Record<string, unknown>)
              : null;
          const name =
            typeof entry?.name === "string" ? entry.name.trim() : "";
          const description =
            typeof entry?.description === "string"
              ? entry.description.trim()
              : "";
          return name && description ? { name, description } : null;
        })
        .filter((item): item is { name: string; description: string } =>
          Boolean(item),
        )
        .slice(0, 4);
      if (foods.length < 3) {
        throw new Error("模型没有返回足够的美食条目，请稍后重试");
      }
      const updated = patchBriefing(targetId, {
        signatureFoods: foods,
        updatedAt: new Date().toISOString(),
      });
      if (!updated) {
        throw new Error("目标国志已不存在，未写入美食结果");
      }
      toast.success("美食图鉴已重新生成", {
        description: `「${active.countryName}」· ${foods.length} 道`,
      });
    } catch (error) {
      toast.error(
        `美食图鉴刷新失败：${
          error instanceof Error ? error.message : "未知错误"
        }`,
      );
    } finally {
      setFoodsRefreshing(false);
    }
  }

  async function refreshActive() {
    if (generating) return;
    await addCountry(active.countryName, true);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("已复制这篇风物志的链接");
    } catch {
      toast.error("复制失败，请手动复制地址栏");
    }
  }

  function normaliseCountry(value: string) {
    return normaliseCountryKey(value);
  }

  function briefingForCountry(countryName: string) {
    const needle = normaliseCountry(countryName);
    return briefings.find(
      (briefing) =>
        normaliseCountry(briefing.countryName) === needle ||
        normaliseCountry(briefing.countryCode) === needle,
    );
  }

  function selectDossier(countryName: string) {
    const briefing = briefingForCountry(countryName);
    if (briefing) {
      changeCountry(briefing);
      return;
    }
    toast.message(`「${countryName}」的风物志正在后台补齐`, {
      description: "生成完成后会自动出现在 Dossiers 栏，不阻塞你浏览其他国家。",
    });
  }

  function removeDossier(countryName: string) {
    const briefing = briefingForCountry(countryName);
    if (briefing) {
      removeCountry(briefing);
      return;
    }
    const removed = removeDossierCountry(countryName);
    if (!removed) {
      toast.message("至少保留一个国家档案");
      return;
    }
    toast.success(`已移除 ${countryName}`);
  }

  /**
   * Single and multi-country trip creation share this entry point.
   * Multi-country companions are appended to the Dossiers bar immediately;
   * missing dossiers are fetched in the background AFTER navigation starts,
   * so `/studio` never waits for a 90s LLM request.
   */
  function createTrip(selection: TripBuilderSelection) {
    const primary = active.countryName;
    const companions = selection.countries.filter(
      (country) =>
        normaliseCountry(country) !== normaliseCountry(primary),
    );
    const countries =
      selection.mode === "multi" ? [primary, ...companions] : [primary];

    if (selection.mode === "multi" && companions.length > 0) {
      for (const country of companions) {
        ensureDossierCountry(country);
      }
      // Fire-and-forget; intentionally not awaited before router.push().
      syncDossierCountries(companions);
    }

    beginTripFromBriefing({
      primaryCountry: primary,
      countries,
      mode: selection.mode,
      countryCode: active.countryCode,
      timezone: active.timezone,
      currencyCode: active.currencyCode,
      summary: active.summary,
    });
    setTripDialogOpen(false);
    router.push(
      `/studio?from=briefing&country=${encodeURIComponent(active.countryCode)}`,
    );
  }

  function seedHighlight(highlight: IconicHighlight) {
    const capital = active.geography?.capital;
    beginTripFromBriefing({
      primaryCountry: active.countryName,
      countries: [active.countryName],
      mode: "single",
      countryCode: active.countryCode,
      timezone: active.timezone,
      currencyCode: active.currencyCode,
      summary: active.summary,
      title: `${active.countryName} · ${highlight.name}`,
      seedHighlights: [
        {
          name: highlight.name,
          city: highlight.city,
          countryName: active.countryName,
          countryCode: active.countryCode,
          imageUrl: highlight.imageUrl,
          oneLiner: highlight.oneLiner,
          coordinates:
            highlight.coordinates ??
            (capital ? { lat: capital.lat, lng: capital.lng } : undefined),
        },
      ],
    });
    toast.success(`已把「${highlight.name}」带入 Day 1`, {
      description: "在造物台里继续补充动线与时间，确认后再保存行程。",
    });
    router.push(
      `/studio?from=briefing&country=${encodeURIComponent(active.countryCode)}`,
    );
  }

  const heroSource = active.heroImage?.trim() || active.image;
  const cover =
    heroSource && !imageFailed[active.countryCode]
      ? heroSource
      : briefingCover(active.countryCode, active.accent);
  const stats = derivedStats(active);
  const activeMeta = meta?.countryCode === active.countryCode ? meta : null;
  const offline = !aiStatus?.configured;

  const sourceBadge = activeMeta
    ? activeMeta.source === "ai"
      ? { label: "AI 实时生成", variant: "moss" as const }
      : activeMeta.source === "cache"
        ? { label: "缓存秒开", variant: "sky" as const }
        : { label: "离线档案", variant: "outline" as const }
    : isArchiveBriefing(active)
      ? { label: "离线档案", variant: "outline" as const }
      : { label: "AI 生成", variant: "moss" as const };

  return (
    <div className="mx-auto max-w-[1680px] px-5 pb-24 pt-7 lg:px-8">
      <header className="flex flex-col justify-between gap-5 border-b border-border pb-5 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="eyebrow">World Briefing</span>
            <span className="h-1 w-1 rounded-full bg-clay" />
            <span className="eyebrow text-clay">国家风物志</span>
          </div>
          <h1 className="font-display-serif not-italic mt-3 max-w-5xl text-balance text-[28px] font-bold leading-[1.14] tracking-tight sm:text-[32px] md:text-[44px]">
            每一道
            <span className="mx-0.5 rounded bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-400">
              子午线
            </span>
            ，
            <span className="block xl:inline">都穿过一段漫长的昨日。</span>
          </h1>
          <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">
            没有哪座城市是一座孤岛。顺着河流的走向、货船的航迹与钟塔的余音，拼凑出一片土地真正的轮廓。
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            {today || "Shanghai Editorial"} · 上海编辑部
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyLink()}
              aria-label="复制链接"
              className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="new-trip-button"
              aria-haspopup="dialog"
              onClick={() => setTripDialogOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-clay px-3.5 text-[11px] font-medium text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Zap className="h-3.5 w-3.5" />
              以此目的地新建行程
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <BriefingPills
        briefings={briefings}
        dossierCountries={dossierCountries}
        activeId={active.id}
        generating={generating}
        progress={progress}
        offline={offline}
        onSelect={selectDossier}
        onRemove={removeDossier}
        onAdd={(query) => addCountry(query)}
      />

      {error ? (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-clay/25 bg-clay/[0.04] px-3.5 py-2.5 text-[11px] text-clay">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 font-mono text-[9px] uppercase tracking-wider opacity-70 hover:opacity-100"
          >
            关闭
          </button>
        </div>
      ) : null}

      {activeMeta ? (
        <div
          data-testid="briefing-generation-meta"
          className="mt-3 flex flex-wrap items-center gap-2 px-0.5 text-[10px] text-muted-foreground"
        >
          <Badge
            variant={activeMeta.source === "ai" ? "moss" : "outline"}
            className="font-mono text-[8px]"
          >
            {activeMeta.source === "ai"
              ? "AI REAL-TIME"
              : activeMeta.source === "cache"
                ? "CACHE HIT"
                : "OFFLINE ARCHIVE"}
          </Badge>
          <span>{activeMeta.notice}</span>
          {activeMeta.elapsedMs ? (
            <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground/60">
              {(activeMeta.elapsedMs / 1000).toFixed(1)}s
            </span>
          ) : null}
          {activeMeta.research
            ?.filter((hit) => /^https?:\/\//i.test(hit.url ?? ""))
            .slice(0, 3)
            .map((hit) => (
            <a
              key={hit.url}
              href={hit.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono text-[8px] text-sky hover:underline"
            >
              {hit.title.slice(0, 22)}
              <ArrowUpRight className="h-2.5 w-2.5" />
            </a>
          ))}
        </div>
      ) : null}

      {/* Hero */}
      <section className="mt-5 animate-fade-up" key={active.id}>
        <div className="group relative overflow-hidden rounded-2xl border border-border bg-muted">
          <img
            ref={heroImageRef}
            key={cover}
            data-testid="hero-image"
            data-country={active.countryCode}
            src={cover}
            alt={`${active.countryName} · ${active.nameEn ?? active.countryCode}`}
            onError={() =>
              setImageFailed((previous) => ({
                ...previous,
                [active.countryCode]: true,
              }))
            }
            loading="eager"
            decoding="async"
            className="h-[300px] w-full object-cover transition-transform duration-[1.4s] group-hover:scale-[1.015] md:h-[360px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 md:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="dark"
                className="gap-1.5 font-mono tracking-[0.12em]"
              >
                <span className="text-[11px] leading-none">
                  {flagEmoji(active.countryCode)}
                </span>
                {active.countryCode} ·{" "}
                {(active.nameEn ?? active.countryName).toUpperCase()}
              </Badge>
              <Badge
                variant="dark"
                className={cn(
                  "gap-1 border-white/15 font-mono text-[8px]",
                  activeMeta?.source === "ai" &&
                    "border-moss/40 bg-moss/20 text-[#c9e3d2]",
                  activeMeta?.source === "cache" &&
                    "border-sky/40 bg-sky/20 text-[#c9e0ef]",
                )}
              >
                {activeMeta?.source === "ai" ? (
                  <Sparkles className="h-2.5 w-2.5" />
                ) : null}
                {sourceBadge.label}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void refreshActive()}
                disabled={generating}
                aria-label="强制刷新这篇风物志"
                title={
                  aiStatus?.configured
                    ? "强制刷新这篇风物志"
                    : "重新载入离线档案（不消耗 Token）"
                }
                className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-black/25 text-white/70 backdrop-blur-md transition-colors hover:text-white disabled:opacity-40"
              >
                <RefreshCw
                  className={cn("h-3 w-3", generating && "animate-spin")}
                />
              </button>
              <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/70 backdrop-blur-md">
                {active.capital ?? active.countryName}
              </span>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-4 text-white md:p-7">
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
              <h2
                data-testid="briefing-hero-title"
                className="font-display-serif text-5xl font-bold leading-none tracking-wider text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)] md:text-6xl"
              >
                {active.countryName}
              </h2>
              <p className="pb-1 text-[12px] text-white/60">
                {active.nameEn ?? active.countryCode} · {active.timezone}
              </p>
            </div>
            <p className="mt-2.5 max-w-2xl text-pretty text-[12.5px] leading-relaxed text-white/80 md:text-[14px]">
              {active.summary ??
                `从政经结构、历史转折与普通人的日常，重新理解${active.countryName}。`}
            </p>
            <div className="mt-3 grid max-w-4xl grid-cols-2 gap-1.5 md:grid-cols-5">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  data-testid="hero-stat"
                  className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm"
                >
                  <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-white/45">
                    {stat.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[11.5px] tracking-tight text-white/90">
                    {stat.value}
                  </p>
                  {stat.detail ? (
                    <p className="mt-0.5 text-[8px] text-white/45">
                      {stat.detail}
                    </p>
                  ) : null}
                </div>
              ))}
              <div
                data-testid="hero-religion"
                className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm"
              >
                <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-white/45">
                  🕌 宗教信仰
                </p>
                <p className="mt-0.5 text-[9.5px] leading-snug text-white/90">
                  {active.religion ?? "宗教数据待补"}
                </p>
              </div>
            </div>
          </div>
        </div>
        {active.imageCredit && !imageFailed[active.countryCode] ? (
          <p
            data-testid="hero-credit"
            className="mt-1.5 text-right font-mono text-[8px] uppercase tracking-[0.12em] text-muted-foreground/60"
          >
            配图 · {active.imageCredit}
          </p>
        ) : null}
      </section>

      {/* Live travel toolbox */}
      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-clay" strokeWidth={1.8} />
              <span className="eyebrow text-clay">
                FIELD TOOLBOX · 地面锚点
              </span>
            </div>
            <h2 className="font-display-serif mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] md:text-[32px]">
              降落之前，先校准当地的晨昏与日常。
            </h2>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-moss/25 bg-moss/[0.05] px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-moss sm:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-moss" />
            live · 每秒刷新
          </span>
        </div>

        <div className="grid gap-3 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <DualClock briefing={active} />
          </div>
          <div className="lg:col-span-4">
            <FxConverter briefing={active} />
          </div>
          <div className="lg:col-span-4">
            <PracticalCard briefing={active} />
          </div>
          <div className="lg:col-span-5">
            <TabooCard briefing={active} />
          </div>
          <div className="lg:col-span-7">
            <FoodsCard
              briefing={active}
              onRefresh={() => void refreshFoods()}
              refreshing={foodsRefreshing}
            />
          </div>
        </div>
      </section>

      {/* Magazine reader */}
      <section className="mt-10">
        <BriefingReader briefing={active} />
      </section>

      <IconicHighlights briefing={active} onSeed={seedHighlight} />

      {/* Next move */}
      <section className="mt-10 rounded-2xl border border-border bg-gradient-to-br from-card to-muted/40 p-6">
        <div className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
          <span className="eyebrow">Next move / 下一步</span>
        </div>
        <div className="mt-3 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-medium">
              把 {active.countryName} 从阅读变成一条路线。
            </h3>
            <p className="mt-1 text-[12px] text-muted-foreground">
              一键把目的地、时区与货币交接给造物台，从原子素材开始排时间轴。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/journeys"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <BookOpen className="h-3.5 w-3.5" />
              看看行囊
            </Link>
            <button
              type="button"
              data-testid="new-trip-button-bottom"
              aria-haspopup="dialog"
              onClick={() => setTripDialogOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-clay px-3.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
            >
              <Zap className="h-3.5 w-3.5" />
              以此目的地新建行程
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-[9px] text-muted-foreground">
        <span className="font-mono uppercase tracking-[0.16em]">
          Words · Meridian Editorial / Live data · /api/fx + Intl
        </span>
        <span className="flex items-center gap-2 font-mono uppercase tracking-[0.16em]">
          {offline ? "📦 离线档案模式" : "🛰️ AI 实时模式"} · 仅代表编辑视角，不构成
          投资或安全建议
        </span>
      </footer>

      <TripBuilderDialog
        open={tripDialogOpen}
        onOpenChange={setTripDialogOpen}
        active={active}
        briefings={briefings}
        onCreate={createTrip}
      />
    </div>
  );
}
