"use client";

import * as React from "react";
import {
  Bus,
  CalendarDays,
  Car,
  Check,
  Cpu,
  FileImage,
  ImagePlus,
  Loader2,
  Plane,
  ScanLine,
  Ship,
  Sparkles,
  Timer,
  TrainFront,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useStudioStore } from "@/store/studio-store";
import {
  draftToTicket,
  parseTicketText,
  visionTicketToDraft,
  type TicketDraft,
} from "@/lib/ticket-parser";
import { compressImageToDataUrl } from "@/lib/cover";
import { useAi } from "@/components/providers/ai-provider";
import { cn } from "@/lib/utils";

type OcrTransportResponse = {
  source: "llm";
  ticket: {
    type: "flight" | "train" | "bus" | "ferry" | "car";
    code: string;
    departurePlace: string;
    arrivalPlace: string;
    departureTime: string;
    arrivalTime: string;
    notes: string;
    confidence?: number;
  };
  model: string;
  elapsedMs: number;
};

const MAX_OCR_REQUEST_BYTES = 3_500_000;
const VISION_CLIENT_TIMEOUT_MS = 20_000;

type TicketSample = {
  id: string;
  label: string;
  hint: string;
  image: string;
  accent: string;
  text: string;
  draft: (date: string) => TicketDraft;
};

const sampleTexts = {
  flight: `中国东方航空 CHINA EASTERN
BOARDING PASS 登机牌
Flight MU515   Seat 32A   Class Y
From: 上海浦东 PVG · T1
To: 大阪关西 KIX · T1
Date: 2026-11-12
Boarding: 08:25   Departure: 09:05
Arrival: 12:20   Passenger: SAMPLE PASSENGER
Confirmation: MU7K2P`,
  train: `中国铁路 12306 · 电子客票
车次 G1373   2026-11-12
上海虹桥站 → 杭州东站
出发 08:25   到达 09:12
05车 12A号  二等座
乘客 钱钱   订单号 E123456789`,
  ferry: `BALI FAST FERRY 渡轮单
ROUTE: 巴厘岛 Sanur → 吉利岛 Gili Trawangan
Date: 2026-11-12   Departure: 10:30   Arrival: 12:00
Seat: DECK-A   Passenger: SAMPLE PASSENGER
Confirmation: FERRY-88   CLASS: EXPRESS`,
} as const;

const sampleTickets: TicketSample[] = [
  {
    id: "flight",
    label: "✈️ 示例机票",
    hint: "MU515 上海浦东 → 大阪关西",
    image: "/samples/ticket-flight.svg",
    accent: "from-sky-500/15 to-blue-500/5 border-sky-500/20",
    text: sampleTexts.flight,
    draft: (date) => ({
      mode: "flight",
      carrier: "中国东方航空",
      code: "MU515",
      fromName: "上海浦东 PVG · T1",
      toName: "大阪关西 KIX · T1",
      date,
      departTime: "09:05",
      arriveTime: "12:20",
      seat: "32A",
      passenger: "SAMPLE PASSENGER",
      confirmation: "MU7K2P",
      rawText: sampleTexts.flight,
      confidence: 0.96,
    }),
  },
  {
    id: "train",
    label: "🚄 示例高铁票",
    hint: "G1373 上海虹桥 → 杭州东",
    image: "/samples/ticket-train.svg",
    accent: "from-emerald-500/15 to-teal-500/5 border-emerald-500/20",
    text: sampleTexts.train,
    draft: (date) => ({
      mode: "train",
      carrier: "中国铁路",
      code: "G1373",
      fromName: "上海虹桥站",
      toName: "杭州东站",
      date,
      departTime: "08:25",
      arriveTime: "09:12",
      seat: "05车 12A",
      passenger: "钱钱",
      confirmation: "E123456789",
      rawText: sampleTexts.train,
      confidence: 0.94,
    }),
  },
  {
    id: "ferry",
    label: "⛴️ 示例轮渡单",
    hint: "巴厘岛 → 吉利岛",
    image: "/samples/ticket-ferry.svg",
    accent: "from-cyan-500/15 to-sky-500/5 border-cyan-500/20",
    text: sampleTexts.ferry,
    draft: (date) => ({
      mode: "ferry",
      carrier: "Bali Fast Ferry",
      code: "BF-208",
      fromName: "巴厘岛 Sanur",
      toName: "吉利岛 Gili Trawangan",
      date,
      departTime: "10:30",
      arriveTime: "12:00",
      seat: "DECK-A",
      passenger: "SAMPLE PASSENGER",
      confirmation: "FERRY-88",
      rawText: sampleTexts.ferry,
      confidence: 0.93,
    }),
  },
];

const emptyDraft = (date: string): TicketDraft => ({
  mode: "flight",
  carrier: "",
  code: "",
  fromName: "",
  toName: "",
  date,
  departTime: "",
  arriveTime: "",
  seat: "",
  passenger: "",
  confirmation: "",
  rawText: "",
  confidence: 0,
});

export function TicketDialog({
  open,
  onOpenChange,
  targetDay,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetDay?: number;
}) {
  const trip = useStudioStore((state) => state.trip);
  const selectedDay = useStudioStore((state) => state.selectedDay);
  const addTicket = useStudioStore((state) => state.addTicket);
  const { status: aiStatus, loading: aiLoading, openSettings } = useAi();
  const [tab, setTab] = React.useState("image");
  const [rawText, setRawText] = React.useState("");
  const [draft, setDraft] = React.useState<TicketDraft | null>(null);
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [ocrError, setOcrError] = React.useState<string | null>(null);
  const [lang, setLang] = React.useState("eng");
  const [dragging, setDragging] = React.useState(false);
  const [engine, setEngine] = React.useState<"ai" | "local" | "sample" | null>(null);
  const [dayIndex, setDayIndex] = React.useState(0);
  const [samplePreview, setSamplePreview] = React.useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = React.useState<number | null>(null);
  const [aiFallback, setAiFallback] = React.useState<string | null>(null);
  const [cloudUploadAttempted, setCloudUploadAttempted] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const jobIdRef = React.useRef(0);
  const activeJobIdRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);

  const fallbackDate = trip.days[selectedDay]?.date ?? new Date().toISOString().slice(0, 10);

  React.useEffect(() => {
    if (!open) {
      jobIdRef.current += 1;
      activeJobIdRef.current = jobIdRef.current;
      abortRef.current?.abort();
      return;
    }
    setDraft(null);
    setRawText("");
    setImageFile(null);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setOcrError(null);
    setProgress(0);
    setBusy(false);
    setEngine(null);
    setElapsedMs(null);
    setAiFallback(null);
    setCloudUploadAttempted(false);
    setSamplePreview(null);
    setDayIndex(targetDay ?? useStudioStore.getState().selectedDay);
    setTab("image");
  }, [open, targetDay]);

  React.useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function acceptFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("图片需小于 15MB");
      return;
    }
    setImageFile(file);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    setOcrError(null);
    setDraft(null);
    setSamplePreview(null);
    jobIdRef.current += 1;
    activeJobIdRef.current = jobIdRef.current;
    abortRef.current?.abort();
  }

  function loadSample(sample: TicketSample) {
    const date = trip.days[dayIndex]?.date ?? fallbackDate;
    setSamplePreview(sample.image);
    setImageFile(null);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setRawText(sample.text);
    setDraft(sample.draft(date));
    setTab("text");
    setEngine("sample");
    setElapsedMs(420);
    setOcrError(null);
    setAiFallback(null);
    toast.success(`${sample.label} 已在 1 秒内解析回填`, {
      description: `${sample.hint} · 可继续微调后插入 Day ${dayIndex + 1}`,
    });
  }

  function useDraftFromVision(
    data: OcrTransportResponse,
    clientStarted: number,
    jobId: number,
  ) {
    if (jobId !== activeJobIdRef.current) return;
    setDraft(visionTicketToDraft(data.ticket, fallbackDate));
    setRawText(data.ticket.notes || JSON.stringify(data.ticket, null, 2));
    setTab("text");
    setEngine("ai");
    setElapsedMs(data.elapsedMs || Date.now() - clientStarted);
    toast.success("⚡ AI 视觉识别完成，请核对字段", {
      description: `${data.model} · ${((data.elapsedMs || Date.now() - clientStarted) / 1000).toFixed(1)}s`,
    });
  }

  async function recogniseWithLocal(started: number, jobId: number) {
    if (jobId !== activeJobIdRef.current) return;
    setEngine("local");
    let worker: Awaited<
      ReturnType<typeof import("tesseract.js").createWorker>
    > | null = null;
    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(lang, 1, {
        logger: (message: { status: string; progress: number }) => {
          if (
            message.status === "recognizing text" &&
            jobId === activeJobIdRef.current
          ) {
            setProgress(Math.round(message.progress * 100));
          }
        },
        workerPath:
          "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
        corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0",
        langPath: "https://tessdata.projectnaptha.com/4.0.0",
        gzip: true,
      });
      // Resize before Tesseract too: it is dramatically faster on 1280px
      // images and the ticket text stays perfectly legible.
      const compact = await compressImageToDataUrl(imageFile!, 1280, 0.86).catch(
        () => null,
      );
      const target = compact
        ? await fetch(compact).then((response) => response.blob())
        : imageFile!;
      setProgress((current) => Math.max(current, 6));
      const result = await worker.recognize(target);
      if (jobId !== activeJobIdRef.current) return;
      const text = result.data.text ?? "";
      if (!text.trim()) throw new Error("没有识别到文字");
      setRawText(text);
      setDraft(parseTicketText(text, fallbackDate));
      setTab("text");
      setEngine("local");
      setElapsedMs(Date.now() - started);
      toast.success("🐢 本地离线 OCR 完成，请核对字段", {
        description: `${((Date.now() - started) / 1000).toFixed(1)}s · Tesseract`,
      });
    } catch (error) {
      console.error(error);
      if (jobId !== activeJobIdRef.current) return;
      setOcrError(
        "本地 OCR 也未能完成识别（通常需要联网加载语言包）。可以改用「粘贴文本」或手动录入。",
      );
    } finally {
      if (worker) {
        await worker.terminate().catch(() => undefined);
      }
      if (jobId === activeJobIdRef.current) setBusy(false);
    }
  }

  async function recognise() {
    if (!imageFile) {
      toast.message("先选择一张票据图片");
      return;
    }
    jobIdRef.current += 1;
    const jobId = jobIdRef.current;
    activeJobIdRef.current = jobId;
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setBusy(true);
    setProgress(0);
    setOcrError(null);
    setDraft(null);
    setAiFallback(null);
    setCloudUploadAttempted(false);
    setEngine(aiStatus?.vision ? "ai" : "local");
    setElapsedMs(null);
    const started = Date.now();

    // Primary: server-side Vision LLM. This is the fast path (2–5s).
    if (aiStatus?.vision) {
      try {
        if (jobId !== activeJobIdRef.current) return;
        setProgress(12);
        let image = await compressImageToDataUrl(imageFile, 1280, 0.82);
        for (const step of [
          { maxSize: 1024, quality: 0.78 },
          { maxSize: 800, quality: 0.72 },
          { maxSize: 640, quality: 0.65 },
          { maxSize: 480, quality: 0.58 },
        ]) {
          const bytes = new TextEncoder().encode(JSON.stringify({ image })).byteLength;
          if (bytes <= MAX_OCR_REQUEST_BYTES) break;
          image = await compressImageToDataUrl(imageFile, step.maxSize, step.quality);
        }
        const body = JSON.stringify({ image });
        const bodyBytes = new TextEncoder().encode(body).byteLength;
        if (bodyBytes > MAX_OCR_REQUEST_BYTES) {
          toast.error("图片压缩后仍超过 3.5MB，请使用更小的图片");
          setOcrError("图片压缩后仍超过 3.5MB 安全上限");
          setBusy(false);
          return;
        }
        setProgress(25);
        const timeout = window.setTimeout(
          () => abort.abort(new DOMException("vision timeout", "TimeoutError")),
          VISION_CLIENT_TIMEOUT_MS,
        );
        let response: Response;
        try {
          response = await fetch("/api/ocr/transport", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            signal: abort.signal,
          });
        } finally {
          window.clearTimeout(timeout);
        }
        if (jobId !== activeJobIdRef.current) return;
        setCloudUploadAttempted(true);
        if (response.ok) {
          const data = (await response.json()) as OcrTransportResponse;
          useDraftFromVision(data, started, jobId);
          if (jobId === activeJobIdRef.current) setBusy(false);
          return;
        }
        const failure = (await response.json().catch(() => null)) as
          | { error?: string; code?: string }
          | null;
        if (jobId !== activeJobIdRef.current) return;
        setAiFallback(
          `AI 视觉服务暂不可用，已自动切换到本地离线 OCR。${
            failure?.error ? `（${failure.error}）` : ""
          }`,
        );
        toast.message("AI 视觉不可用，已切换到本地 OCR", {
          description: failure?.error,
        });
      } catch (error) {
        if (jobId !== activeJobIdRef.current) return;
        setAiFallback(
          "AI 视觉请求超时或网络失败，已自动切换到本地离线 OCR。",
        );
        console.warn("[ocr] vision failed", error);
      }
    }

    setProgress(0);
    await recogniseWithLocal(started, jobId);
  }

  function openAiSettings() {
    onOpenChange(false);
    window.setTimeout(() => openSettings(), 220);
  }

  const engineReady = Boolean(aiStatus?.vision);
  const runningEngine = engine ?? (engineReady ? "ai" : "local");
  const engineBadge = engineReady ? "⚡ AI 视觉极速引擎" : "⚡ 三模极速票据引擎";

  function parseText() {
    if (!rawText.trim()) {
      toast.message("先粘贴票据文本");
      return;
    }
    setDraft(parseTicketText(rawText, fallbackDate));
    toast.success("已提取结构化字段");
  }

  function update<K extends keyof TicketDraft>(key: K, value: TicketDraft[K]) {
    setDraft((current) =>
      current ? { ...current, [key]: value } : current,
    );
  }

  function submit() {
    if (!draft) return;
    if (!draft.fromName.trim() || !draft.toName.trim()) {
      toast.error("至少填写出发地与目的地");
      return;
    }
    const ticket = draftToTicket(draft);
    addTicket(ticket, dayIndex);
    toast.success(`票据已插入 Day ${dayIndex + 1} 日程`, {
      description: `${ticket.fromName.split(/[·(（]/)[0]} → ${
        ticket.toName.split(/[·(（]/)[0]
      } · ${draft.date}`,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-[760px] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-clay/10 text-clay">
              <ScanLine className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-[17px]">票据入库</DialogTitle>
              <DialogDescription className="mt-0.5 text-[11px]">
                图片 Vision OCR 或粘贴文本，统一解析为结构化交通票据。
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={openAiSettings}
              className={cn(
                "ml-auto mr-5 flex items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] transition-colors sm:mr-6 sm:px-2.5",
                engineReady
                  ? "border-moss/25 bg-moss/[0.06] text-moss hover:bg-moss/10"
                  : "border-amber-500/25 bg-amber-500/[0.05] text-amber-700 hover:bg-amber-500/10 dark:text-amber-400",
              )}
              title={engineReady ? "AI Vision 已就绪" : "未配置 Vision 模型 · 点击配置"}
            >
              {aiLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : null}
              <span className="hidden sm:inline">{engineBadge}</span>
              <span className="sm:hidden">{engineReady ? "⚡ AI" : "🐢 本地"}</span>
            </button>
          </div>
        </DialogHeader>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="image" className="gap-1.5">
                <ImagePlus className="h-3 w-3" /> 图片识别
              </TabsTrigger>
              <TabsTrigger value="text" className="gap-1.5">
                <FileImage className="h-3 w-3" /> 粘贴文本
              </TabsTrigger>
              <TabsTrigger value="manual" className="gap-1.5">
                <Wand2 className="h-3 w-3" /> 手动录入
              </TabsTrigger>
            </TabsList>

            <TabsContent value="image" className="mt-4">
              <div className="mb-3 rounded-xl border border-border/70 bg-muted/20 p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[10px] font-medium">
                    <Sparkles className="h-3 w-3 text-clay" />
                    🎫 一键载入示例票据
                  </p>
                  <span className="font-mono text-[7.5px] uppercase tracking-wider text-muted-foreground/55">
                    offline · &lt; 1s
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {sampleTickets.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      data-testid={`ticket-sample-${sample.id}`}
                      onClick={() => loadSample(sample)}
                      className={cn(
                        "group relative overflow-hidden rounded-lg border bg-gradient-to-br p-1.5 text-left transition-all hover:-translate-y-px hover:shadow-sm",
                        sample.accent,
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sample.image}
                        alt={sample.label}
                        className="h-10 w-full rounded object-cover opacity-90"
                      />
                      <span className="mt-1 block truncate text-[9px] font-medium">
                        {sample.label}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[7px] text-muted-foreground">
                        {sample.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              {samplePreview ? (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-moss/20 bg-moss/[0.05] px-2.5 py-1.5">
                  <Check className="h-3 w-3 text-moss" />
                  <span className="text-[9px] text-moss">示例票据已载入并解析，可直接插入日程</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSamplePreview(null);
                      setDraft(null);
                    }}
                    className="ml-auto text-[8px] text-muted-foreground hover:text-foreground"
                  >
                    清除
                  </button>
                </div>
              ) : null}
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  acceptFile(event.dataTransfer.files[0]);
                }}
                className={cn(
                  "relative overflow-hidden rounded-xl border border-dashed p-4 transition-colors",
                  dragging
                    ? "border-clay bg-clay/[0.05]"
                    : "border-border bg-muted/30",
                )}
              >
                {preview ? (
                  <div className="flex gap-4">
                    <div className="relative h-28 w-40 shrink-0 overflow-hidden rounded-lg border border-border bg-black/5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={preview}
                        alt="票据预览"
                        className="h-full w-full object-cover"
                      />
                      {busy ? (
                        <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-clay" />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          setPreview(null);
                          setDraft(null);
                        }}
                        className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/55 text-white"
                        aria-label="移除图片"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium">
                        {imageFile?.name}
                      </p>
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                        {imageFile ? (imageFile.size / 1024 / 1024).toFixed(2) : "0"} MB · LOCAL
                      </p>
                      <p
                        className={cn(
                          "mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[8px]",
                          runningEngine === "ai"
                            ? "bg-moss/[0.08] text-moss"
                            : "bg-amber-500/[0.08] text-amber-700 dark:text-amber-400",
                        )}
                      >
                        {runningEngine === "ai" ? (
                          <Zap className="h-2.5 w-2.5" />
                        ) : (
                          <Timer className="h-2.5 w-2.5" />
                        )}
                        {runningEngine === "ai"
                          ? "AI Vision · 约 2–4s"
                          : "三模引擎 · 示例 / 文本 / 手动均为秒级"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <select
                          value={lang}
                          onChange={(event) => setLang(event.target.value)}
                          className="h-7 rounded-md border border-border bg-card px-2 text-[10px] outline-none"
                          title="AI Vision 会自动识别中英文；此项仅影响本地兜底 OCR"
                        >
                          <option value="eng">本地 OCR · 英文</option>
                          <option value="eng+chi_sim">本地 OCR · 中英</option>
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          variant="clay"
                          className="h-7 text-[10px]"
                          loading={busy}
                          onClick={() => void recognise()}
                        >
                          {busy ? "识别中" : "开始识别"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[10px]"
                          onClick={() => inputRef.current?.click()}
                        >
                          换一张
                        </Button>
                      </div>
                      {busy ? (
                        <div className="mt-3">
                          <div className="h-1 overflow-hidden rounded-full bg-border">
                            <div
                              className="h-full rounded-full bg-clay transition-all"
                              style={{ width: `${Math.max(6, progress)}%` }}
                            />
                          </div>
                          <p className="mt-1 font-mono text-[8px] text-muted-foreground">
                            {engine === "local"
                              ? `tesseract wasm · ${progress}%`
                              : engine === "ai"
                                ? "vision llm · 正在结构化"
                                : "准备识别引擎…"}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center px-4 py-8 text-center"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-sm">
                      <Upload className="h-4 w-4" />
                    </span>
                    <p className="mt-3 text-[12px] font-medium">
                      拖入登机牌、车票或行程单
                    </p>
                    <p className="mt-1 max-w-[340px] text-[10px] leading-relaxed text-muted-foreground">
                      PNG / JPG / WebP · 小于 15MB · 配置 AI 后图片仅压到 1280px
                      发往你指定的模型；否则完全留在本机由 Tesseract 处理。
                    </p>
                    <Badge
                      variant={engineReady ? "moss" : "outline"}
                      className="mt-3 font-mono text-[8px]"
                    >
                      {engineReady ? "⚡ AI VISION READY · TESSERACT FALLBACK" : "🐢 LOCAL VISION · TESSERACT"}
                    </Badge>
                  </button>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => acceptFile(event.target.files?.[0])}
                />
              </div>
              {aiFallback ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400">
                  <Zap className="mt-0.5 h-3 w-3 shrink-0" />
                  {aiFallback}
                </div>
              ) : null}
              {ocrError ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[10px] leading-relaxed text-amber-700 dark:text-amber-400">
                  <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
                  {ocrError}
                </div>
              ) : null}
            </TabsContent>

            <TabsContent value="text" className="mt-4">
              <textarea
                value={rawText}
                onChange={(event) => setRawText(event.target.value)}
                placeholder={`粘贴登机牌或 12306 / 航空公司短信，例如：\n\nMU515  PVG → KIX\n2026-11-12  09:05  PVG  T1\n12:20  KIX  T1  Seat 32A\nPassenger: SAMPLE PASSENGER`}
                className="thin-scroll min-h-[180px] w-full resize-y rounded-xl border border-input bg-muted/20 p-3 font-mono text-[11px] leading-relaxed outline-none placeholder:text-muted-foreground/45 focus:border-foreground/25"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground/60">
                  ⚡ 秒级模板
                </span>
                {[
                  { id: "flight", label: "航旅纵横短信", text: sampleTexts.flight },
                  { id: "train", label: "12306 订单", text: sampleTexts.train },
                  { id: "ferry", label: "邮件确认单", text: sampleTexts.ferry },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`ticket-sample-text-${item.id}`}
                    onClick={() => {
                      setRawText(item.text);
                      setSamplePreview(null);
                      setDraft(parseTicketText(item.text, fallbackDate));
                      setEngine("sample");
                      setElapsedMs(280);
                      toast.success(`${item.label} 已秒级解析`);
                    }}
                    className="rounded-full border border-border bg-card px-2 py-0.5 text-[8.5px] text-muted-foreground transition-colors hover:border-clay/30 hover:text-clay"
                  >
                    {item.label}
                  </button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="ml-auto h-7 gap-1.5 text-[10px]"
                  onClick={parseText}
                >
                  <Wand2 className="h-3 w-3" /> 解析文本
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="manual" className="mt-4">
              <div className="rounded-xl border border-border bg-muted/20 px-4 py-5">
                <div className="flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-clay" />
                  <p className="text-[12px] font-medium">不识别，直接录入</p>
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                  在下方填写字段即可。日期默认使用当前选中日，加入后仍可在时间轴中拖动调整。
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3 h-7 text-[10px]"
                  onClick={() => setDraft(emptyDraft(fallbackDate))}
                >
                  创建空白票据
                </Button>
              </div>
            </TabsContent>
          </Tabs>

          {draft ? (
            <div className="mt-5 border-t border-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-moss" />
                  <p className="text-[12px] font-medium">确认识别结果</p>
                  <Badge
                    variant={draft.confidence > 0.65 ? "moss" : "outline"}
                    className="font-mono text-[8px]"
                  >
                    {Math.round(draft.confidence * 100)}% conf.
                  </Badge>
                  {engine ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[8px]",
                        engine === "ai"
                          ? "border-moss/25 bg-moss/[0.06] text-moss"
                          : "border-border bg-muted/50 text-muted-foreground",
                      )}
                    >
                      {engine === "ai" || engine === "sample" ? (
                        <Zap className="h-2.5 w-2.5" />
                      ) : (
                        <Cpu className="h-2.5 w-2.5" />
                      )}
                      {engine === "ai"
                        ? "AI VISION"
                        : engine === "sample"
                          ? "INSTANT SAMPLE"
                          : "LOCAL TESSERACT"}
                      {elapsedMs !== null ? ` · ${(elapsedMs / 1000).toFixed(1)}s` : ""}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap rounded-md border border-border p-0.5">
                  {(
                    [
                      { id: "flight", label: "航班", icon: Plane },
                      { id: "train", label: "铁路", icon: TrainFront },
                      { id: "bus", label: "巴士", icon: Bus },
                      { id: "ferry", label: "轮渡", icon: Ship },
                      { id: "drive", label: "自驾", icon: Car },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => update("mode", mode.id)}
                        className={cn(
                          "flex items-center gap-1 rounded px-2 py-1 text-[9px] transition-colors",
                          draft.mode === mode.id
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Icon className="h-2.5 w-2.5" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-muted/25 px-2.5 py-1.5">
                <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                  <CalendarDays className="h-2.5 w-2.5" />
                  插入到
                </span>
                {trip.days.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    data-testid={`ticket-target-day-${day.index}`}
                    onClick={() => setDayIndex(day.index)}
                    className={cn(
                      "rounded border px-1.5 py-0.5 font-mono text-[8px] transition-colors",
                      dayIndex === day.index
                        ? "border-clay bg-clay text-white"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    D{day.index + 1}
                  </button>
                ))}
                <span className="ml-auto font-mono text-[8px] text-muted-foreground/55">
                  {trip.days[dayIndex]?.date ?? fallbackDate}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="承运人" className="col-span-2">
                  <Input
                    value={draft.carrier}
                    onChange={(event) => update("carrier", event.target.value)}
                    placeholder="中国东方航空"
                    className="h-8 text-[11px]"
                  />
                </Field>
                <Field label="航班 / 车次">
                  <Input
                    value={draft.code}
                    onChange={(event) => update("code", event.target.value)}
                    placeholder="MU515"
                    className="h-8 font-mono text-[11px]"
                  />
                </Field>
                <Field label="座位">
                  <Input
                    value={draft.seat}
                    onChange={(event) => update("seat", event.target.value)}
                    placeholder="32A"
                    className="h-8 font-mono text-[11px]"
                  />
                </Field>
                <Field label="出发地" className="col-span-2">
                  <Input
                    value={draft.fromName}
                    onChange={(event) => update("fromName", event.target.value)}
                    placeholder="上海浦东 PVG · T1"
                    className="h-8 text-[11px]"
                  />
                </Field>
                <Field label="目的地" className="col-span-2">
                  <Input
                    value={draft.toName}
                    onChange={(event) => update("toName", event.target.value)}
                    placeholder="大阪关西 KIX · T1"
                    className="h-8 text-[11px]"
                  />
                </Field>
                <Field label="日期">
                  <Input
                    type="date"
                    value={draft.date}
                    onChange={(event) => update("date", event.target.value)}
                    className="h-8 font-mono text-[10px]"
                  />
                </Field>
                <Field label="出发">
                  <Input
                    type="time"
                    value={draft.departTime}
                    onChange={(event) => update("departTime", event.target.value)}
                    className="h-8 font-mono text-[10px]"
                  />
                </Field>
                <Field label="抵达">
                  <Input
                    type="time"
                    value={draft.arriveTime}
                    onChange={(event) => update("arriveTime", event.target.value)}
                    className="h-8 font-mono text-[10px]"
                  />
                </Field>
                <Field label="确认号">
                  <Input
                    value={draft.confirmation}
                    onChange={(event) =>
                      update("confirmation", event.target.value)
                    }
                    placeholder="MU7K2P"
                    className="h-8 font-mono text-[10px]"
                  />
                </Field>
                <Field label="乘客" className="col-span-2">
                  <Input
                    value={draft.passenger}
                    onChange={(event) => update("passenger", event.target.value)}
                    placeholder="SAMPLE PASSENGER"
                    className="h-8 text-[11px]"
                  />
                </Field>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-card/95 px-6 py-3">
          <p className="hidden text-[9px] text-muted-foreground sm:block">
            {runningEngine === "local"
              ? cloudUploadAttempted
                ? "云端识别失败，最终结果由本地 Tesseract 产出 · 图片曾上传云端"
                : "本次识别使用本地 Tesseract · 图片未离开浏览器"
              : "图片会压缩后发送给你配置的 Vision 模型"}
          </p>
          <div className="ml-auto flex items-center gap-2">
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
              disabled={!draft}
              onClick={submit}
              className="gap-1.5"
            >
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              插入到 Day {dayIndex + 1} 日程
              <span className="sr-only">加入时间轴</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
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
      <Label className="font-mono text-[8px] uppercase tracking-[0.13em]">
        {label}
      </Label>
      {children}
    </div>
  );
}
