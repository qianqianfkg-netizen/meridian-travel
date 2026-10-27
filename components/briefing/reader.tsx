"use client";

import * as React from "react";
import {
  ChevronDown,
  Clock3,
  ListTree,
  Pause,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import type { CountryBriefing } from "@/types/schema";
import { isArchiveBriefing } from "@/lib/briefings";
import { GeographyMapCard } from "@/components/briefing/geography-map-card";
import { cn } from "@/lib/utils";

type ChapterKey =
  | "geographyAndEndowment"
  | "currentStatus"
  | "historicalEvolution"
  | "futureOutlook";

const CHAPTERS: Array<{
  key: ChapterKey;
  roman: string;
  kicker: string;
  title: string;
  subtitle: string;
}> = [
  {
    key: "geographyAndEndowment",
    roman: "第一章",
    kicker: "CHAPTER 01 · GEOGRAPHY",
    title: "山川与疆域",
    subtitle: "地理环境与天然禀赋",
  },
  {
    key: "currentStatus",
    roman: "第二章",
    kicker: "CHAPTER 02 · NOW",
    title: "当下镜像",
    subtitle: "政经结构与社会切面",
  },
  {
    key: "historicalEvolution",
    roman: "第三章",
    kicker: "CHAPTER 03 · HISTORY",
    title: "历史回响",
    subtitle: "它为何演变成今天的模样",
  },
  {
    key: "futureOutlook",
    roman: "第四章",
    kicker: "CHAPTER 04 · FUTURE",
    title: "未来十字路口",
    subtitle: "机遇与挑战",
  },
];

function paragraphsOf(text: string) {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function readingStats(briefing: CountryBriefing) {
  const chars = CHAPTERS.reduce(
    (total, chapter) =>
      total + (briefing.deepDive[chapter.key] ?? "").replace(/\s/g, "").length,
    0,
  );
  return {
    chars,
    minutes: Math.max(1, Math.round(chars / 380)),
  };
}

function speechText(briefing: CountryBriefing) {
  return CHAPTERS.map((chapter) => {
    const body = (briefing.deepDive[chapter.key] ?? "")
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .join("。");
    return `${chapter.roman}，${chapter.title}：${chapter.subtitle}。${body}`;
  }).join("\n\n");
}

type SpeechState = "idle" | "speaking" | "paused";

export function BriefingReader({ briefing }: { briefing: CountryBriefing }) {
  const stats = readingStats(briefing);
  const [open, setOpen] = React.useState<Record<ChapterKey, boolean>>({
    geographyAndEndowment: true,
    currentStatus: true,
    historicalEvolution: true,
    futureOutlook: true,
  });
  const [speech, setSpeech] = React.useState<SpeechState>("idle");
  const [activeChapter, setActiveChapter] =
    React.useState<ChapterKey>("geographyAndEndowment");
  const speechTimer = React.useRef<number | null>(null);

  // Reset the reading state when switching countries.
  React.useEffect(() => {
    setOpen({
      geographyAndEndowment: true,
      currentStatus: true,
      historicalEvolution: true,
      futureOutlook: true,
    });
    setActiveChapter("geographyAndEndowment");
  }, [briefing.id]);

  // Always stop the voice when leaving the page or the country.
  React.useEffect(() => {
    return () => {
      if (typeof window === "undefined") return;
      window.speechSynthesis?.cancel();
      if (speechTimer.current) window.clearTimeout(speechTimer.current);
    };
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis?.cancel();
    setSpeech("idle");
  }, [briefing.id]);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top,
          );
        const id = visible[0]?.target.getAttribute("data-chapter");
        if (id) setActiveChapter(id as ChapterKey);
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: 0 },
    );
    CHAPTERS.forEach((chapter, index) => {
      const element = document.getElementById(`briefing-chapter-${index}`);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [briefing.id, open]);

  function toggleSpeech() {
    if (typeof window === "undefined") return;
    if (!("speechSynthesis" in window)) {
      toast.error("当前浏览器不支持 Web Speech，请换用 Chrome / Safari 试用听书。");
      return;
    }
    const synth = window.speechSynthesis;
    if (speech === "speaking") {
      synth.pause();
      setSpeech("paused");
      return;
    }
    if (speech === "paused") {
      synth.resume();
      setSpeech("speaking");
      return;
    }

    synth.cancel();
    if (speechTimer.current) window.clearTimeout(speechTimer.current);
    const text = speechText(briefing);
    if (!text.trim()) {
      toast.message("这篇档案还没有可朗读的正文");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 0.94;
    utterance.pitch = 1;
    utterance.onend = () => setSpeech("idle");
    utterance.onerror = () => setSpeech("idle");
    setSpeech("speaking");
    // Chrome occasionally drops a speak() issued in the same tick as cancel().
    speechTimer.current = window.setTimeout(() => synth.speak(utterance), 60);
  }

  function stopSpeech() {
    if (typeof window === "undefined") return;
    if (speechTimer.current) window.clearTimeout(speechTimer.current);
    window.speechSynthesis?.cancel();
    setSpeech("idle");
  }

  function scrollToChapter(key: ChapterKey) {
    const index = CHAPTERS.findIndex((chapter) => chapter.key === key);
    const element = document.getElementById(`briefing-chapter-${index}`);
    element?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveChapter(key);
  }

  const allOpen = CHAPTERS.every((chapter) => open[chapter.key]);

  return (
    <section className="min-w-0">
      <div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ListTree className="h-3.5 w-3.5 text-clay" strokeWidth={1.7} />
            <span className="eyebrow text-clay">
              DEEP DIVE · 山河与昨日
            </span>
          </div>
          <h2 className="font-display-serif mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] md:text-[32px]">
            在风景的背面，阅读一片土地的来路。
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
            <span>{stats.chars.toLocaleString("zh-CN")} 字</span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span>约 {stats.minutes} 分钟</span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span>{isArchiveBriefing(briefing) ? "离线档案" : "AI 实时生成"}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="speech-status"
            className="mr-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground"
          >
            {speech === "speaking"
              ? "朗读中"
              : speech === "paused"
                ? "已暂停"
                : "待朗读"}
          </span>
          <button
            type="button"
            data-testid="speech-toggle"
            onClick={toggleSpeech}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[11px] font-medium text-background transition-opacity hover:opacity-90"
          >
            {speech === "speaking" ? (
              <Pause className="h-3 w-3" />
            ) : speech === "paused" ? (
              <Play className="h-3 w-3" />
            ) : (
              <Volume2 className="h-3 w-3" />
            )}
            {speech === "speaking"
              ? "暂停朗读"
              : speech === "paused"
                ? "继续朗读"
                : "🎧 朗读全文"}
          </button>
          {speech !== "idle" ? (
            <button
              type="button"
              onClick={stopSpeech}
              aria-label="停止朗读"
              className="grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground"
            >
              <Square className="h-3 w-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() =>
              setOpen({
                geographyAndEndowment: !allOpen,
                currentStatus: !allOpen,
                historicalEvolution: !allOpen,
                futureOutlook: !allOpen,
              })
            }
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-[10px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronDown
              className={cn(
                "h-3 w-3 transition-transform",
                !allOpen && "-rotate-90",
              )}
            />
            {allOpen ? "全部收起" : "全部展开"}
          </button>
        </div>
      </div>

      {/* Mobile table of contents */}
      <div className="thin-scroll mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {CHAPTERS.map((chapter, index) => (
          <button
            key={chapter.key}
            type="button"
            onClick={() => scrollToChapter(chapter.key)}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-[10px] transition-colors",
              activeChapter === chapter.key
                ? "border-clay/40 bg-clay/10 text-clay"
                : "border-border text-muted-foreground",
            )}
          >
            {String(index + 1).padStart(2, "0")} · {chapter.title}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-10">
        <nav className="hidden lg:block">
          <div className="sticky top-36">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
              Contents
            </p>
            <div className="mt-3 space-y-1">
              {CHAPTERS.map((chapter, index) => (
                <button
                  key={chapter.key}
                  type="button"
                  onClick={() => scrollToChapter(chapter.key)}
                  className={cn(
                    "group flex w-full items-start gap-2 rounded-lg border-l-2 px-2 py-2 text-left transition-colors",
                    activeChapter === chapter.key
                      ? "border-clay bg-clay/[0.06]"
                      : "border-transparent hover:bg-accent/50",
                  )}
                >
                  <span className="mt-0.5 font-mono text-[9px] text-muted-foreground/70">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] font-medium leading-snug">
                      {chapter.title}
                    </span>
                    <span className="mt-0.5 block text-[9.5px] leading-snug text-muted-foreground">
                      {chapter.subtitle}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-dashed border-border p-3">
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">
                Listening
              </p>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
                点击右上角「朗读全文」，可边走边听。使用浏览器原生语音，
                不消耗任何 Token。
              </p>
            </div>
          </div>
        </nav>

        <article className="min-w-0">
          {CHAPTERS.map((chapter, index) => {
            const text = briefing.deepDive[chapter.key] ?? "";
            const paragraphs = paragraphsOf(text);
            const expanded = open[chapter.key];
            return (
              <section
                key={chapter.key}
                id={`briefing-chapter-${index}`}
                data-chapter={chapter.key}
                className="scroll-mt-32 border-b border-border/70 py-7 first:pt-0 last:border-b-0"
              >
                <button
                  type="button"
                  data-testid={`chapter-toggle-${index}`}
                  aria-expanded={expanded}
                  onClick={() =>
                    setOpen((previous) => ({
                      ...previous,
                      [chapter.key]: !previous[chapter.key],
                    }))
                  }
                  className="group flex w-full items-start justify-between gap-4 text-left"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-clay">
                      {chapter.kicker}
                      <span className="h-px w-6 bg-clay/30" />
                      <span className="text-muted-foreground/60">
                        {chapter.roman}
                      </span>
                    </span>
                    <span className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-display-serif text-[22px] font-bold leading-tight tracking-[-0.02em] md:text-[26px]">
                        {chapter.title}
                      </span>
                      <span className="text-[12px] text-muted-foreground">
                        {chapter.subtitle}
                      </span>
                    </span>
                    {!expanded ? (
                      <span className="mt-2 line-clamp-2 block max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
                        {paragraphs[0] ?? ""}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2 py-1 font-mono text-[8px] uppercase tracking-[0.1em] text-muted-foreground transition-colors group-hover:text-foreground">
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 transition-transform",
                        !expanded && "-rotate-90",
                      )}
                    />
                    {expanded ? "收起" : "展开"}
                  </span>
                </button>

                {expanded ? (
                  <div
                    data-testid={`chapter-body-${index}`}
                    className="mt-5 w-full"
                  >
                    {chapter.key === "geographyAndEndowment" ? (
                      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
                        <div
                          data-testid="geography-prose"
                          className="space-y-4 lg:col-span-7"
                        >
                          {paragraphs.map((paragraph, paragraphIndex) => (
                            <p
                              key={`${chapter.key}-${paragraphIndex}`}
                              className="break-words text-justify text-[15px] leading-[1.9] text-foreground/85 md:text-[16px]"
                            >
                              {paragraph}
                            </p>
                          ))}
                        </div>
                        <div className="w-full lg:col-span-5 lg:sticky lg:top-24 lg:justify-self-end">
                          <GeographyMapCard briefing={briefing} />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {paragraphs.map((paragraph, paragraphIndex) => (
                          <p
                            key={`${chapter.key}-${paragraphIndex}`}
                            className="break-words text-justify text-[15px] leading-[1.9] text-foreground/85 md:text-[16px]"
                          >
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </section>
            );
          })}

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[9px] text-muted-foreground">
            <span className="flex items-center gap-1.5 font-mono uppercase tracking-[0.14em]">
              <Clock3 className="h-3 w-3" />
              更新于 {new Date(briefing.updatedAt).toISOString().slice(0, 10)} ·{" "}
              {isArchiveBriefing(briefing) ? "Meridian 离线档案" : "AI 实时生成"}
            </span>
            <span className="font-mono uppercase tracking-[0.14em]">
              编辑视角 · 不构成投资或安全建议
            </span>
          </footer>
        </article>
      </div>
    </section>
  );
}
