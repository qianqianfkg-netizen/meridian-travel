"use client";

import * as React from "react";
import {
  ClipboardPaste,
  Cpu,
  Layers,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  AttractionAtomsResponseSchema,
  RestaurantAtomsResponseSchema,
  type AtomFocus,
  type AtomGranularity,
  type AtomSource,
  type DestinationAtom,
} from "@/types/atom";
import { bindAtomStore, useAtomStore } from "@/store/atom-store";
import {
  atomMatchesArea,
  atomMatchesProjectScope,
  canonicalCountry,
  resolveProjectScope,
  scopeCountryCounts,
} from "@/lib/atoms/scope";
import { useStudioStore } from "@/store/studio-store";
import { useAi } from "@/components/providers/ai-provider";
import {
  AtomCard,
  type DayOption,
} from "@/components/studio/atom-card";
import { AtomDetailDrawer } from "@/components/studio/atom-detail-drawer";
import { ManualAtomDialog } from "@/components/studio/manual-atom-dialog";
import { cn } from "@/lib/utils";

type TabId = "attraction" | "restaurant" | "wishlist";
type Mode = "search" | "paste";
type SortId = "recommended" | "rating" | "duration";

type Meta = {
  source: AtomSource;
  notice?: string;
  elapsedMs?: number;
  cached?: boolean;
  granularity?: AtomGranularity;
  focus?: AtomFocus;
};

function granularityLabel(granularity?: AtomGranularity) {
  if (granularity === "poi") return "🎯 单点级";
  if (granularity === "area") return "📍 行政区级";
  if (granularity === "city") return "🏙️ 城市级";
  if (granularity === "country") return "🌍 国家/大区级";
  return "🔎 检索";
}

const QUICK_DESTINATIONS = [
  { label: "土耳其", value: "土耳其 伊斯坦布尔+卡帕多奇亚" },
  { label: "柬埔寨", value: "柬埔寨 吴哥窟" },
  { label: "肯尼亚", value: "肯尼亚 马赛马拉 Safari" },
  { label: "日本", value: "日本 京都" },
];

const PASTE_SAMPLE = `D1 伊斯坦布尔老城：清晨先去圣索菲亚大教堂，避开旅行团；然后步行去蓝色清真寺和地下水宫。中午在 Tarihi Sultanahmet Köftecisi 吃肉丸。
D2 下午逛大巴扎，傍晚去加拉塔塔看日落；晚餐订 Seven Hills Restaurant 的天台，正对两座清真寺。`;
// The extra spaces keep the template literal readable while the sample stays
// a single dense paragraph for the demo.

function readError(raw: unknown) {
  if (raw && typeof raw === "object" && "error" in raw) {
    return String((raw as { error?: unknown }).error ?? "请求失败");
  }
  return "请求失败";
}

function normaliseName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function errorText(reason: unknown): string {
  if (reason instanceof Error && reason.message.trim()) return reason.message;
  return "未知错误";
}

/** Describe a failed AI fetch with HTTP status + backend error code/stage. */
async function postJson(url: string, body: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (networkError) {
    throw new Error(
      `[Network] 无法连接抓取接口：${
        networkError instanceof Error ? networkError.message : "网络异常"
      }`,
    );
  }
  const text = await response.text().catch(() => "");
  let raw: unknown = null;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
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
      "抓取失败";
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
  return raw;
}

function sortAtoms(atoms: DestinationAtom[], sort: SortId) {
  const list = [...atoms];
  if (sort === "rating") {
    return list.sort(
      (a, b) =>
        (b.kind === "restaurant" ? b.googleRating : b.rating ?? 0) -
        (a.kind === "restaurant" ? a.googleRating : a.rating ?? 0),
    );
  }
  if (sort === "duration") {
    return list.sort((a, b) => a.durationHours - b.durationHours);
  }
  return list.sort((a, b) => {
    const score = (atom: DestinationAtom) =>
      atom.kind === "restaurant"
        ? atom.overallScore
        : (atom.rating ?? 4.2) * 18;
    return score(b) - score(a);
  });
}

function sourceLabel(source?: AtomSource) {
  if (source === "ai") return "AI 实时";
  if (source === "cache") return "缓存命中";
  if (source === "paste") return "攻略拆解";
  return "离线档案";
}

export function AtomLibraryPanel() {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const importAtoms = useStudioStore((state) => state.importAtoms);
  const addEntity = useStudioStore((state) => state.addEntity);
  const { status: engineStatus, loading: engineLoading } = useAi();

  const atoms = useAtomStore((state) => state.atoms);
  const wishlist = useAtomStore((state) => state.wishlist);
  const selected = useAtomStore((state) => state.selected);
  const addAtoms = useAtomStore((state) => state.addAtoms);
  const clearAtoms = useAtomStore((state) => state.clearAtoms);
  const toggleWishlist = useAtomStore((state) => state.toggleWishlist);
  const toggleSelected = useAtomStore((state) => state.toggleSelected);
  const clearSelection = useAtomStore((state) => state.clearSelection);
  const setStoredDestination = useAtomStore((state) => state.setDestination);

  const [mode, setMode] = React.useState<Mode>("search");
  const [queryInput, setQueryInput] = React.useState(
    trip.destination || trip.country,
  );
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [rawText, setRawText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<Meta | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<TabId>("attraction");
  const [cityFilter, setCityFilter] = React.useState("all");
  const [sort, setSort] = React.useState<SortId>("recommended");
  const [keyword, setKeyword] = React.useState("");
  const [detail, setDetail] = React.useState<DestinationAtom | null>(null);
  const [manualOpen, setManualOpen] = React.useState(false);
  const [bulkDay, setBulkDay] = React.useState(selectedDay);
  const [tripEntitiesOpen, setTripEntitiesOpen] = React.useState(true);
  const [scopeFilter, setScopeFilter] = React.useState<
    "scope" | "all" | `country:${string}`
  >("scope");
  const [pinnedIds, setPinnedIds] = React.useState<string[]>([]);
  const [focusArea, setFocusArea] = React.useState<string | null>(null);
  const lastTripId = React.useRef(trip.id);

  React.useEffect(() => bindAtomStore(), []);

  /**
   * Local input state only. Typing/clearing never writes to the store and
   * never triggers a request; a deliberate 抓取/更新 click (or Enter) does.
   *
   * The ONLY time we seed the input is when the active trip (`project.id`)
   * actually changes. In particular: an empty input must stay empty — no
   * effect is allowed to write the trip destination back on every render.
   */
  React.useEffect(() => {
    if (lastTripId.current === trip.id) return;
    lastTripId.current = trip.id;
    setQueryInput(trip.destination || trip.country);
    setScopeFilter("scope");
    setPinnedIds([]);
    setFocusArea(null);
    setCityFilter("all");
    setKeyword("");
    clearSelection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, trip.destination, trip.country, clearSelection]);

  React.useEffect(() => {
    setBulkDay((current) =>
      Math.min(current, Math.max(0, trip.days.length - 1)),
    );
  }, [trip.days.length]);

  const days: DayOption[] = trip.days.map((day) => ({
    index: day.index,
    date: day.date,
  }));

  const projectScope = React.useMemo(() => resolveProjectScope(trip), [trip]);
  const scopeCountries = projectScope.countries;
  const isMultiCountry = projectScope.isMulti;
  const scopeLabel = projectScope.destination || trip.country;
  const countryCounts = React.useMemo(
    () => scopeCountryCounts(atoms),
    [atoms],
  );
  const tripScopedAtoms = React.useMemo(
    () => atoms.filter((atom) => atomMatchesProjectScope(atom, trip)),
    [atoms, trip],
  );
  const scopedBaseAtoms = React.useMemo(() => {
    if (scopeFilter === "all") return atoms;
    if (scopeFilter.startsWith("country:")) {
      const country = scopeFilter.slice("country:".length);
      return atoms.filter(
        (atom) => canonicalCountry(atom.country) === country,
      );
    }
    return tripScopedAtoms;
  }, [atoms, scopeFilter, tripScopedAtoms]);

  /** A precise POI fetch gets pinned to the top of the current filter. */
  const pinnedAtoms = React.useMemo(() => {
    if (!pinnedIds.length) return [] as DestinationAtom[];
    const ids = new Set(pinnedIds);
    return atoms.filter((atom) => {
      if (!ids.has(atom.id)) return false;
      if (scopeFilter === "all") return true;
      if (scopeFilter.startsWith("country:")) {
        return (
          canonicalCountry(atom.country) ===
          scopeFilter.slice("country:".length)
        );
      }
      // A deliberate single-POI search is allowed to surface that exact card
      // even when it is cross-scope. The library itself stays strict; only the
      // explicitly fetched POI is pinned. Multi-country trips keep the same
      // rule inside their linked-country scope.
      if (isMultiCountry) return atomMatchesProjectScope(atom, trip);
      return true;
    });
  }, [atoms, pinnedIds, scopeFilter, trip]);

  const scopedAtoms = React.useMemo(() => {
    const seen = new Set<string>();
    const merged: DestinationAtom[] = [];
    for (const atom of [...pinnedAtoms, ...scopedBaseAtoms]) {
      if (seen.has(atom.id)) continue;
      seen.add(atom.id);
      merged.push(atom);
    }
    return merged;
  }, [pinnedAtoms, scopedBaseAtoms]);

  /** Area fetch (e.g. 京都东山区) narrows the list, not just the city. */
  const areaScopedAtoms = React.useMemo(() => {
    if (!focusArea) return scopedAtoms;
    const pin = new Set(pinnedIds);
    const filtered = scopedAtoms.filter(
      (atom) =>
        pin.has(atom.id) ||
        atomMatchesArea(atom, focusArea, projectScope.focusCity),
    );
    return filtered.length ? filtered : scopedAtoms;
  }, [scopedAtoms, focusArea, pinnedIds, projectScope.focusCity]);

  const allAttractions = React.useMemo(
    () => areaScopedAtoms.filter((atom) => atom.kind === "attraction"),
    [areaScopedAtoms],
  );
  const allRestaurants = React.useMemo(
    () => areaScopedAtoms.filter((atom) => atom.kind === "restaurant"),
    [areaScopedAtoms],
  );
  const wishlistAtoms = React.useMemo(() => {
    const ids = new Set(wishlist);
    return atoms.filter((atom) => ids.has(atom.id));
  }, [atoms, wishlist]);

  const cities = React.useMemo(
    () => Array.from(new Set(areaScopedAtoms.map((atom) => atom.city))).sort(),
    [areaScopedAtoms],
  );

  React.useEffect(() => {
    if (
      scopeFilter.startsWith("country:") &&
      (!isMultiCountry || !scopeCountries.includes(scopeFilter.slice(8)))
    ) {
      setScopeFilter("scope");
    }
  }, [isMultiCountry, scopeCountries, scopeFilter]);

  React.useEffect(() => {
    if (cityFilter !== "all" && !cities.includes(cityFilter)) {
      setCityFilter("all");
    }
  }, [cities, cityFilter]);

  const pool =
    tab === "attraction"
      ? allAttractions
      : tab === "restaurant"
        ? allRestaurants
        : wishlistAtoms;

  const visible = React.useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    const filtered = pool.filter((atom) => {
      if (cityFilter !== "all" && atom.city !== cityFilter) return false;
      if (!needle) return true;
      return (
        atom.name.toLowerCase().includes(needle) ||
        atom.nameEn?.toLowerCase().includes(needle) ||
        atom.city.toLowerCase().includes(needle) ||
        atom.categoryLabel.toLowerCase().includes(needle) ||
        atom.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
    const sorted = sortAtoms(filtered, sort);
    if (!pinnedIds.length) return sorted;
    const pin = new Set(pinnedIds);
    return [
      ...sorted.filter((atom) => pin.has(atom.id)),
      ...sorted.filter((atom) => !pin.has(atom.id)),
    ];
  }, [pool, keyword, cityFilter, sort, pinnedIds]);

  const selectedAtoms = React.useMemo(() => {
    const ids = new Set(selected);
    return atoms.filter((atom) => ids.has(atom.id));
  }, [atoms, selected]);

  const selectedWishlist = detail ? wishlist.includes(detail.id) : false;
  const scopeEmpty =
    atoms.length > 0 && scopedBaseAtoms.length === 0 && scopeFilter !== "all";

  async function searchAll(forceRefresh = false) {
    const destination = queryInput.trim();
    if (!destination) {
      toast.error("请先输入国家、城市/区或具体景点/餐厅名");
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const scopePayload = {
      destination: projectScope.destination || trip.destination,
      countries: scopeCountries,
    };
    try {
      const [attractionResult, restaurantResult] = await Promise.allSettled([
        postJson("/api/atoms/attractions", {
          destination,
          mode: "search",
          forceRefresh,
          scope: scopePayload,
        }).then((raw) => AttractionAtomsResponseSchema.parse(raw)),
        postJson("/api/atoms/restaurants", {
          destination,
          forceRefresh,
          scope: scopePayload,
        }).then((raw) => RestaurantAtomsResponseSchema.parse(raw)),
      ]);

      const incoming: DestinationAtom[] = [];
      if (attractionResult.status === "fulfilled") {
        incoming.push(...attractionResult.value.atoms);
      }
      if (restaurantResult.status === "fulfilled") {
        incoming.push(...restaurantResult.value.atoms);
      }

      if (!incoming.length) {
        const parts: string[] = [];
        if (attractionResult.status === "rejected") {
          parts.push(`景点接口：${errorText(attractionResult.reason)}`);
        }
        if (restaurantResult.status === "rejected") {
          parts.push(`餐厅接口：${errorText(restaurantResult.reason)}`);
        }
        throw new Error(
          parts.length
            ? `抓取失败 —— ${parts.join("；")}`
            : "没有抓取到原子素材（两个接口均无结果）",
        );
      }

      const { added, updated, total } = addAtoms(incoming);
      setStoredDestination(destination);

      const attractionMeta =
        attractionResult.status === "fulfilled" ? attractionResult.value : null;
      const restaurantMeta =
        restaurantResult.status === "fulfilled" ? restaurantResult.value : null;
      const granularity =
        attractionMeta?.granularity ?? restaurantMeta?.granularity;
      const focus = attractionMeta?.focus ?? restaurantMeta?.focus;
      const matchedName = focus?.matchedName;

      // Precise POI fetches are pinned to the top — even when the atom belongs
      // to another country and the strict scope would normally hide it.
      const pinned =
        granularity === "poi"
          ? incoming
              .filter((atom) =>
                matchedName
                  ? normaliseName(atom.name) === normaliseName(matchedName) ||
                    (atom.nameEn &&
                      normaliseName(atom.nameEn) === normaliseName(matchedName))
                  : atom.kind === (focus?.itemKind ?? "attraction"),
              )
              .slice(0, 1)
              .map((atom) => atom.id)
          : [];
      if (granularity === "poi" && !pinned.length && incoming[0]) {
        pinned.push(incoming[0].id);
      }
      setPinnedIds(pinned);
      setFocusArea(granularity === "area" ? focus?.area ?? null : null);

      if (focus?.city) {
        const nextCities = new Set([
          ...atoms.map((atom) => atom.city),
          ...incoming.map((atom) => atom.city),
        ]);
        const focusCountry = canonicalCountry(focus.country);
        const focusVisible =
          scopeFilter === "all" ||
          granularity === "poi" ||
          !focusCountry ||
          scopeCountries.includes(focusCountry);
        if (focusVisible && nextCities.has(focus.city)) {
          setCityFilter(focus.city);
        } else {
          setCityFilter("all");
        }
      } else {
        setCityFilter("all");
      }

      setTab(
        focus?.itemKind === "restaurant" || !attractionMeta
          ? "restaurant"
          : "attraction",
      );
      clearSelection();
      const primary = attractionMeta ?? restaurantMeta;
      setNotice({
        source: primary?.source ?? "archive",
        notice: primary?.notice,
        elapsedMs: primary?.elapsedMs,
        cached: primary?.cached,
        granularity,
        focus,
      });

      const outside = incoming.filter(
        (atom) => !atomMatchesProjectScope(atom, trip),
      ).length;
      const failed = [attractionResult, restaurantResult].filter(
        (result) => result.status === "rejected",
      ).length;
      if (failed) {
        const reason =
          attractionResult.status === "rejected"
            ? attractionResult.reason
            : restaurantResult.status === "rejected"
              ? restaurantResult.reason
              : null;
        setError(
          `部分接口失败，已保留成功结果：${errorText(reason)}`,
        );
      }
      toast.success(
        `已入库 ${added} 个新原子${updated ? ` · 更新 ${updated} 个` : ""}`,
        {
          description: `${atoms.length} → ${total} 张卡 · ${sourceLabel(
            primary?.source,
          )} · ${granularityLabel(granularity)}${
            pinned.length
              ? ` · 已置顶 ${focus?.matchedName ?? incoming[0]?.name ?? ""}`
              : outside
                ? ` · ${outside} 个不在当前作用域`
                : ""
          }`,
        },
      );
    } catch (err) {
      const message = errorText(err);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function decomposePaste() {
    const destination =
      queryInput.trim() || projectScope.destination || trip.destination;
    if (rawText.trim().length < 12) {
      toast.error("请粘贴至少 12 个字的攻略文本");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const raw = await postJson("/api/atoms/attractions", {
        destination,
        mode: "paste",
        rawText,
        scope: {
          destination: projectScope.destination || trip.destination,
          countries: scopeCountries,
        },
      });
      const parsed = AttractionAtomsResponseSchema.parse(raw);
      const { added, updated } = addAtoms(parsed.atoms);
      setStoredDestination(destination);
      setPinnedIds([]);
      setFocusArea(null);
      setCityFilter("all");
      clearSelection();
      setNotice({
        source: parsed.source,
        notice: parsed.notice,
        elapsedMs: parsed.elapsedMs,
        cached: parsed.cached,
        granularity: parsed.granularity,
        focus: parsed.focus,
      });
      setTab(parsed.attractions.length ? "attraction" : "restaurant");
      const outside = parsed.atoms.filter(
        (atom) => !atomMatchesProjectScope(atom, trip),
      ).length;
      toast.success(
        `攻略拆解完成 · 新增 ${added} 个原子${updated ? ` · 更新 ${updated} 个` : ""}`,
        {
          description: `${parsed.attractions.length} 个景点 · ${
            parsed.restaurants.length
          } 个餐厅${
            outside
              ? ` · ${outside} 个不在当前作用域，展开全量库查看`
              : ""
          }`,
        },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "拆解失败";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function handleToggleWishlist(atom: DestinationAtom) {
    const added = toggleWishlist(atom.id);
    toast.success(added ? "已加入心愿单" : "已移出心愿单", {
      description: atom.name,
    });
  }

  function handleImport(atom: DestinationAtom, dayIndex: number) {
    const result = importAtoms([atom], dayIndex);
    if (!result.items) {
      toast.message("这一天已在日程中", { description: atom.name });
      return;
    }
    toast.success(`已导入 Day ${result.day + 1}`, {
      description: `${atom.name} · ${atom.durationHours}h`,
    });
  }

  function importSelection() {
    if (!selectedAtoms.length) return;
    const result = importAtoms(selectedAtoms, bulkDay);
    if (!result.items) {
      toast.message("这些素材当天已在日程中");
      clearSelection();
      return;
    }
    toast.success(`已批量导入 ${result.items} 项到 Day ${result.day + 1}`, {
      description: selectedAtoms.map((atom) => atom.name).join(" · "),
    });
    clearSelection();
  }

  function saveManual(atom: DestinationAtom, dayIndex?: number) {
    const { added, updated } = addAtoms([atom]);
    if (dayIndex !== undefined) {
      const result = importAtoms([atom], dayIndex);
      toast.success(
        `已保存并导入 Day ${result.day + 1}`,
        {
          description: result.items
            ? `${atom.name} · ${atom.durationHours}h`
            : `${atom.name}（当天已有，仅保存）`,
        },
      );
    } else {
      toast.success(added ? "已存入素材库" : "已更新素材", {
        description: `${atom.name}${updated ? " · 覆盖同名字段" : ""}`,
      });
    }
  }

  function changeScope(next: "scope" | "all" | `country:${string}`) {
    setScopeFilter(next);
    setPinnedIds([]);
    setFocusArea(null);
    setCityFilter("all");
    clearSelection();
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden border-border/70 bg-background/55 lg:border-r">
      {/* ---------------- header ---------------- */}
      <div className="shrink-0 border-b border-border/70 px-3.5 pb-2.5 pt-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
              <span className="eyebrow">Atom Library · M03</span>
            </div>
            <h2 className="mt-1 flex items-baseline gap-1.5 text-[15px] font-medium">
              原子素材库
              <span className="font-mono text-[8px] font-normal text-muted-foreground/60">
                {scopeFilter === "all"
                  ? atoms.length
                  : `${scopedAtoms.length}/${atoms.length}`}{" "}
                atoms
              </span>
            </h2>
          </div>
          <span
            data-testid="atom-engine-pill"
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em]",
              engineStatus?.configured
                ? "border-moss/25 bg-moss/[0.06] text-moss"
                : "border-amber-500/25 bg-amber-500/[0.06] text-amber-700 dark:text-amber-400",
            )}
          >
            {engineLoading ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
            ) : engineStatus?.configured ? (
              <Zap className="h-2.5 w-2.5" />
            ) : (
              <Cpu className="h-2.5 w-2.5" />
            )}
            {engineStatus?.configured ? "AI 实时" : "离线档案"}
          </span>
        </div>

        {/* destination scope — strict by default, never mix countries */}
        <div className="mt-2 flex items-center justify-between">
          <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground/50">
            Scope
          </span>
          <span
            data-testid="atom-scope-summary"
            className="max-w-[230px] truncate font-mono text-[7px] text-muted-foreground/55"
          >
            {isMultiCountry ? "联游" : "当前"} ·{" "}
            {scopeCountries.length ? scopeCountries.join(" / ") : scopeLabel}
          </span>
        </div>
        {isMultiCountry ? (
          <div
            data-testid="atom-scope-switch"
            className="mt-1 flex flex-wrap gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5"
            role="group"
            aria-label="联游国家作用域"
          >
            <button
              type="button"
              data-testid="atom-scope-multi-all"
              aria-pressed={scopeFilter === "scope"}
              onClick={() => changeScope("scope")}
              className={cn(
                "flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[8.5px] transition-colors",
                scopeFilter === "scope"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              全部联游国
              <span className="rounded bg-muted px-1 font-mono text-[7.5px]">
                ({tripScopedAtoms.length})
              </span>
            </button>
            {scopeCountries.map((country) => {
              const count = countryCounts.get(country) ?? 0;
              const active = scopeFilter === `country:${country}`;
              return (
                <button
                  key={country}
                  type="button"
                  data-testid={`atom-scope-country-${country}`}
                  aria-pressed={active}
                  onClick={() => changeScope(`country:${country}`)}
                  className={cn(
                    "flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[8.5px] transition-colors",
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {country}
                  <span className="rounded bg-muted px-1 font-mono text-[7.5px]">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            data-testid="atom-scope-switch"
            className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5"
            role="group"
            aria-label="素材库作用域"
          >
            <button
              type="button"
              data-testid="atom-scope-current"
              aria-pressed={scopeFilter === "scope"}
              onClick={() => changeScope("scope")}
              className={cn(
                "flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[8.5px] transition-colors",
                scopeFilter === "scope"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">📍 当前目的地</span>
              <span
                data-testid="atom-scope-current-count"
                className="shrink-0 rounded bg-muted px-1 font-mono text-[7.5px]"
              >
                ({tripScopedAtoms.length})
              </span>
            </button>
            <button
              type="button"
              data-testid="atom-scope-all"
              aria-pressed={scopeFilter === "all"}
              onClick={() => changeScope("all")}
              className={cn(
                "flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[8.5px] transition-colors",
                scopeFilter === "all"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">🌐 展开全量库</span>
              <span
                data-testid="atom-scope-all-count"
                className="shrink-0 rounded bg-muted px-1 font-mono text-[7.5px]"
              >
                ({atoms.length})
              </span>
            </button>
          </div>
        )}

        {/* mode switch */}
        <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5">
          <button
            type="button"
            data-testid="atom-mode-search"
            onClick={() => setMode("search")}
            className={cn(
              "flex h-7 items-center justify-center gap-1 rounded-md text-[9.5px] transition-colors",
              mode === "search"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Search className="h-2.5 w-2.5" />
            目的地全网采集
          </button>
          <button
            type="button"
            data-testid="atom-mode-paste"
            onClick={() => setMode("paste")}
            className={cn(
              "flex h-7 items-center justify-center gap-1 rounded-md text-[9.5px] transition-colors",
              mode === "paste"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ClipboardPaste className="h-2.5 w-2.5" />
            粘贴攻略拆解
          </button>
        </div>

        {mode === "search" ? (
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <MapPin className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                <input
                  ref={inputRef}
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void searchAll();
                  }}
                  data-testid="atom-destination-input"
                  placeholder="输入国家、城市/区（如：京都岚山）或具体景点/餐厅名..."
                  className="h-8 w-full rounded-lg border border-input bg-card/70 pl-7 pr-7 text-[10px] outline-none placeholder:text-muted-foreground/55 focus:border-foreground/25"
                />
                {queryInput ? (
                  <button
                    type="button"
                    data-testid="atom-destination-clear"
                    aria-label="清空目的地输入"
                    onClick={() => {
                      setQueryInput("");
                      inputRef.current?.focus();
                    }}
                    className="absolute right-1.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-muted-foreground/55 transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void searchAll(true)}
                disabled={busy}
                title="强制刷新（跳过缓存）"
                aria-label="强制刷新（跳过缓存）"
                data-testid="atom-refresh-button"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay disabled:opacity-40"
              >
                <RefreshCw className={cn("h-3 w-3", busy && "animate-spin")} />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void searchAll()}
                disabled={busy}
                data-testid="atom-search-button"
                className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-clay text-[10px] font-medium text-white transition-colors hover:bg-clay/90 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {busy ? "抓取中…" : "抓取景点 & 餐厅"}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-muted-foreground/45">
                quick
              </span>
              {QUICK_DESTINATIONS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  data-testid={`atom-quick-${item.label}`}
                  onClick={() => setQueryInput(item.value)}
                  className="rounded-full border border-border/70 px-1.5 py-0.5 text-[8px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-1.5">
            <textarea
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              data-testid="atom-paste-input"
              placeholder="粘贴小红书 / 马蜂窝 / 公众号攻略原文，或一段行程笔记。AI 会拆成景点与餐厅原子，并补全缺失字段。"
              className="thin-scroll min-h-[86px] w-full resize-y rounded-lg border border-input bg-card/60 p-2 text-[10px] leading-relaxed outline-none placeholder:text-muted-foreground/50 focus:border-foreground/25"
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRawText(PASTE_SAMPLE)}
                data-testid="atom-paste-sample"
                className="h-8 shrink-0 rounded-lg border border-border px-2 text-[9px] text-muted-foreground transition-colors hover:text-foreground"
              >
                示例
              </button>
              <button
                type="button"
                onClick={() => void decomposePaste()}
                disabled={busy}
                data-testid="atom-paste-button"
                className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-clay text-[10px] font-medium text-white transition-colors hover:bg-clay/90 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Zap className="h-3 w-3" />
                )}
                {busy ? "拆解中…" : "⚡ AI 拆解为原子卡片"}
              </button>
            </div>
          </div>
        )}

        {notice || error ? (
          <div className="mt-1.5 space-y-1">
            {notice ? (
              <p
                data-testid="atom-notice"
                className="line-clamp-2 text-[8px] leading-relaxed text-muted-foreground/70"
              >
                <span className="font-mono uppercase tracking-[0.08em] text-moss">
                  {sourceLabel(notice.source)}
                </span>
                {notice.granularity
                  ? ` · ${granularityLabel(notice.granularity)}`
                  : ""}
                {notice.elapsedMs !== undefined
                  ? ` · ${(notice.elapsedMs / 1000).toFixed(1)}s`
                  : ""}
                {notice.notice ? ` · ${notice.notice}` : ""}
              </p>
            ) : null}
            {notice?.granularity || focusArea ? (
              <div className="flex flex-wrap items-center gap-1">
                {notice?.granularity ? (
                  <span
                    data-testid="atom-focus-label"
                    className="inline-flex items-center gap-1 rounded bg-moss/[0.08] px-1.5 py-0.5 text-[8px] text-moss"
                  >
                    {granularityLabel(notice.granularity)}
                    {[
                      notice.focus?.city,
                      notice.focus?.area,
                      notice.focus?.matchedName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
                {focusArea ? (
                  <button
                    type="button"
                    data-testid="atom-area-focus"
                    onClick={() => {
                      setFocusArea(null);
                      setCityFilter("all");
                    }}
                    className="inline-flex items-center gap-1 rounded border border-clay/25 bg-clay/[0.06] px-1.5 py-0.5 text-[8px] text-clay"
                  >
                    行政区：{focusArea}
                    <X className="h-2.5 w-2.5" />
                  </button>
                ) : null}
              </div>
            ) : null}
            {error ? (
              <p
                data-testid="atom-error"
                className="line-clamp-2 rounded border border-clay/20 bg-clay/[0.05] px-1.5 py-1 text-[8px] leading-relaxed text-clay"
              >
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ---------------- tabs + filters ---------------- */}
      <div className="shrink-0 border-b border-border/60 px-3 pb-2 pt-2">
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              ["attraction", `🏛️ 景点库`, allAttractions.length],
              ["restaurant", `🍽️ 餐厅库`, allRestaurants.length],
              ["wishlist", `⭐ 心愿单池`, wishlistAtoms.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              data-testid={`atom-tab-${id}`}
              onClick={() => setTab(id)}
              className={cn(
                "flex h-7 items-center justify-center gap-1 rounded-md border text-[9px] transition-colors",
                tab === id
                  ? "border-clay/25 bg-clay/[0.07] text-clay"
                  : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <span>{label}</span>
              <span
                data-testid={`atom-count-${id}`}
                className="rounded bg-muted px-1 font-mono text-[8px]"
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-1.5 flex items-center gap-1">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              data-testid="atom-keyword-filter"
              placeholder="关键词过滤…"
              className="h-7 w-full rounded border border-input bg-card/60 py-1 pl-6 pr-1 text-[9px] outline-none focus:border-foreground/25"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(event) => setCityFilter(event.target.value)}
            data-testid="atom-city-filter"
            aria-label="按城市筛选"
            className="h-7 max-w-[86px] rounded border border-input bg-card/60 px-1 text-[9px] text-muted-foreground outline-none"
          >
            <option value="all">全部城市</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortId)}
            data-testid="atom-sort"
            aria-label="排序"
            className="h-7 max-w-[82px] rounded border border-input bg-card/60 px-1 text-[9px] text-muted-foreground outline-none"
          >
            <option value="recommended">推荐排序</option>
            <option value="rating">评分优先</option>
            <option value="duration">时长优先</option>
          </select>
        </div>
      </div>

      {/* ---------------- existing trip entities (drag-compatible) ---------------- */}
      {trip.entities.length ? (
        <div className="shrink-0 border-b border-border/60 px-3 py-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground/55">
              已在行程 · {trip.entities.length}
            </span>
            <button
              type="button"
              onClick={() => setTripEntitiesOpen((current) => !current)}
              className="font-mono text-[7px] uppercase tracking-[0.1em] text-muted-foreground/45 hover:text-clay"
            >
              {tripEntitiesOpen ? "收起" : "展开"}
            </button>
          </div>
          {tripEntitiesOpen ? (
            <div className="thin-scroll mt-1 flex gap-1 overflow-x-auto pb-0.5">
              {trip.entities.map((entity) => (
                <div
                  key={entity.id}
                  draggable
                  data-testid="trip-entity-chip"
                  data-entity-id={entity.id}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(
                      "application/x-meridian-entity",
                      entity.id,
                    );
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => {
                    addEntity(entity.id, selectedDay);
                    toast.success(`已加入 Day ${selectedDay + 1}`, {
                      description: entity.name,
                    });
                  }}
                  title={`拖拽或点击加入 Day ${selectedDay + 1}`}
                  className="shrink-0 cursor-grab rounded-md border border-border/70 bg-card px-1.5 py-0.5 text-[8px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay active:cursor-grabbing"
                >
                  {entity.name}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ---------------- list ---------------- */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {visible.length ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="font-mono text-[7px] uppercase tracking-[0.14em] text-muted-foreground/45">
                {visible.length} {tab === "wishlist" ? "saved" : "visible"} ·{" "}
                {cityFilter === "all" ? "all cities" : cityFilter}
              </span>
              {tab !== "wishlist" ? (
                <button
                  type="button"
                  onClick={() => {
                    const ids = visible.map((atom) => atom.id);
                    const allSelected = ids.every((id) => selected.includes(id));
                    useAtomStore
                      .getState()
                      .setSelected(allSelected ? [] : ids);
                  }}
                  className="font-mono text-[7px] uppercase tracking-[0.1em] text-muted-foreground/50 hover:text-clay"
                >
                  {visible.every((atom) => selected.includes(atom.id))
                    ? "取消全选"
                    : "全选"}
                </button>
              ) : null}
            </div>
            {visible.map((atom) => (
              <AtomCard
                key={atom.id}
                atom={atom}
                days={days}
                actions={{
                  wishlisted: wishlist.includes(atom.id),
                  selected: selected.includes(atom.id),
                  onOpen: setDetail,
                  onToggleWishlist: handleToggleWishlist,
                  onToggleSelect: (target) => toggleSelected(target.id),
                  onImport: handleImport,
                }}
              />
            ))}
          </div>
        ) : (
          <div
            data-testid="atom-empty-state"
            className="grid place-items-center px-4 py-12 text-center"
          >
            <Layers className="h-6 w-6 text-muted-foreground/25" />
            <p className="mt-2.5 text-[11px] text-muted-foreground">
              {scopeEmpty
                ? "当前行程作用域暂无素材"
                : atoms.length
                  ? tab === "wishlist"
                    ? "心愿单还是空的"
                    : "没有匹配的原子卡片"
                  : "素材库还是空的"}
            </p>
            <p className="mt-1 max-w-[220px] text-[9px] leading-relaxed text-muted-foreground/55">
              {scopeEmpty
                ? "点击上方「🌐 展开全量库」，或在上方抓取当前目的地。"
                : atoms.length
                  ? tab === "wishlist"
                    ? "点卡片右上角的 ⭐ 收藏，再回到这里统一导入。"
                    : "换个关键词、城市筛选或作用域试试。"
                  : "在上方输入国家、城市/区或具体景点名后点「抓取景点 & 餐厅」，或粘贴一段攻略让 AI 拆解。"}
            </p>
          </div>
        )}
      </div>

      {/* ---------------- bulk bar ---------------- */}
      {selected.length ? (
        <div
          data-testid="atom-bulk-bar"
          className="shrink-0 border-t border-clay/25 bg-clay/[0.06] px-3 py-2"
        >
          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 rounded bg-clay px-1.5 py-0.5 font-mono text-[8px] text-white">
              <Star className="h-2 w-2 fill-current" />
              已选 {selected.length} 项
            </span>
            <select
              value={bulkDay}
              onChange={(event) => setBulkDay(Number(event.target.value))}
              data-testid="atom-bulk-day"
              aria-label="批量导入日期"
              className="h-6 rounded border border-clay/25 bg-card px-1 text-[8px] text-clay outline-none"
            >
              {days.map((day) => (
                <option key={day.index} value={day.index}>
                  Day {day.index + 1}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={importSelection}
              data-testid="atom-bulk-import"
              className="flex h-6 items-center gap-1 rounded bg-clay px-2 text-[8px] font-medium text-white transition-colors hover:bg-clay/90"
            >
              <Plus className="h-2.5 w-2.5" />
              一键导入
            </button>
            <button
              type="button"
              onClick={clearSelection}
              data-testid="atom-bulk-clear"
              aria-label="清空选择"
              className="ml-auto grid h-6 w-6 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* ---------------- footer ---------------- */}
      <div className="shrink-0 border-t border-border/70 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            data-testid="atom-manual-open"
            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-clay/25 bg-clay/[0.05] text-[9.5px] text-clay transition-colors hover:bg-clay/10"
          >
            <Plus className="h-3 w-3" />
            手动添加并 AI 补全
          </button>
          {atoms.length ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("清空当前素材库？心愿单与选择也会被清空。")) {
                  clearAtoms();
                  toast.success("素材库已清空");
                }
              }}
              title="清空素材库"
              aria-label="清空素材库"
              data-testid="atom-clear-library"
              className="grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground/60 transition-colors hover:border-clay/30 hover:text-clay"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.12em] text-muted-foreground/40">
          <UtensilsCrossed className="h-2.5 w-2.5" />
          click card · dossier drawer · ⭐ wishlist · bulk import
        </p>
      </div>

      <AtomDetailDrawer
        atom={detail}
        days={days}
        wishlisted={selectedWishlist}
        onClose={() => setDetail(null)}
        onToggleWishlist={handleToggleWishlist}
        onImport={(atom, dayIndex) => {
          handleImport(atom, dayIndex);
        }}
      />

      <ManualAtomDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        defaultDestination={queryInput || trip.destination}
        onSave={saveManual}
      />
    </section>
  );
}
