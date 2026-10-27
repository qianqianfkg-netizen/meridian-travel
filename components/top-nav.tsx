"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Cpu,
  Earth,
  LayoutGrid,
  Lock,
  LockOpen,
  Luggage,
  Moon,
  Newspaper,
  Settings2,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAi } from "@/components/providers/ai-provider";
import { usePasscode } from "@/components/auth/passcode-provider";

const navigation = [
  {
    href: "/briefing",
    label: "风物志",
    english: "Briefing",
    icon: Newspaper,
  },
  {
    href: "/studio",
    label: "造物台",
    english: "Studio",
    icon: LayoutGrid,
  },
  {
    href: "/journeys",
    label: "我的行囊",
    english: "Journeys",
    icon: Luggage,
  },
  {
    href: "/globe",
    label: "地球相册",
    english: "Globe",
    icon: Earth,
  },
] as const;

function Mark() {
  return (
    <span className="relative grid h-8 w-8 place-items-center rounded-full border border-foreground/15 bg-card">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="h-[22px] w-[22px]"
        aria-hidden="true"
      >
        <circle cx="16" cy="16" r="12.5" stroke="currentColor" strokeWidth="1" opacity=".35" />
        <ellipse
          cx="16"
          cy="16"
          rx="5.2"
          ry="12.5"
          stroke="currentColor"
          strokeWidth="1"
          opacity=".7"
          transform="rotate(28 16 16)"
        />
        <circle cx="16" cy="16" r="2.1" fill="hsl(var(--clay))" />
        <path d="M16 1.8v4.4M16 25.8v4.4" stroke="currentColor" strokeWidth="1" opacity=".5" />
      </svg>
    </span>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { status, loading, openSettings } = useAi();
  const passcode = usePasscode();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-6 px-5 lg:px-8">
        <Link
          href="/briefing"
          className="group flex shrink-0 items-center gap-3"
          aria-label="Meridian 首页"
        >
          <Mark />
          <span className="hidden flex-col leading-none sm:flex">
            <span className="text-[13px] font-semibold uppercase tracking-[0.2em]">
              Meridian
            </span>
            <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.26em] text-muted-foreground">
              Travel Workbench
            </span>
          </span>
        </Link>

        <nav
          className="mx-auto flex h-full items-stretch gap-0.5 sm:gap-1"
          aria-label="主导航"
        >
          {navigation.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-2 rounded-lg px-2.5 text-[13px] transition-colors sm:px-4",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5",
                    active ? "text-clay" : "",
                  )}
                  strokeWidth={1.7}
                />
                <span className="hidden md:inline">{item.label}</span>
                <span className="sr-only md:hidden">{item.label}</span>
                <span
                  className={cn(
                    "absolute inset-x-3 -bottom-px h-px bg-clay transition-all duration-300",
                    active ? "opacity-100" : "opacity-0 group-hover:opacity-40",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {passcode.required ? (
            <button
              type="button"
              onClick={passcode.open}
              data-testid="passcode-badge"
              aria-label={
                passcode.unlocked
                  ? "内测口令已解锁，点击管理"
                  : "内测口令待解锁，点击输入"
              }
              title={
                passcode.unlocked
                  ? "内测口令已解锁 · 30 天有效"
                  : "内测口令待解锁 · 点击输入邀请口令"
              }
              className={cn(
                "group flex h-8 items-center gap-1.5 rounded-lg border px-2 transition-all",
                passcode.unlocked
                  ? "border-moss/25 bg-moss/[0.06] text-moss hover:bg-moss/10"
                  : "border-clay/25 bg-clay/[0.06] text-clay hover:bg-clay/10",
              )}
            >
              {passcode.unlocked ? (
                <LockOpen className="h-3 w-3" strokeWidth={1.8} />
              ) : (
                <Lock className="h-3 w-3" strokeWidth={1.8} />
              )}
              <span className="hidden font-mono text-[8px] uppercase tracking-[0.12em] sm:inline">
                {passcode.unlocked ? "🔓 已解锁" : "🔒 待解锁"}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={openSettings}
            data-testid="ai-engine-status"
            className={cn(
              "group ml-1 flex h-8 items-center gap-1.5 rounded-lg border px-2 transition-all",
              status?.configured
                ? "border-moss/25 bg-moss/[0.06] text-moss hover:bg-moss/10"
                : "border-amber-500/20 bg-amber-500/[0.04] text-amber-700 hover:bg-amber-500/[0.08] dark:text-amber-400",
            )}
            aria-label={
              status?.configured
                ? "AI 实时引擎已就绪，点击配置"
                : "演示模式，未配置 API Key，点击配置"
            }
            title={
              status?.configured
                ? `AI 实时 · ${status.model ?? ""} · ${status.vision ? "Vision 已就绪" : "仅文本"}`
                : "演示模式 · 点击配置 AI 引擎"
            }
          >
            <span className="relative flex h-1.5 w-1.5">
              {loading ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground" />
              ) : (
                <>
                  <span
                    className={cn(
                      "absolute inline-flex h-full w-full animate-ping rounded-full opacity-50",
                      status?.configured ? "bg-moss" : "bg-amber-500",
                    )}
                  />
                  <span
                    className={cn(
                      "relative inline-flex h-1.5 w-1.5 rounded-full",
                      status?.configured ? "bg-moss" : "bg-amber-500",
                    )}
                  />
                </>
              )}
            </span>
            {status?.configured ? (
              <Cpu className="h-3 w-3" strokeWidth={1.8} />
            ) : (
              <Settings2 className="h-3 w-3" strokeWidth={1.8} />
            )}
            <span className="hidden font-mono text-[8px] uppercase tracking-[0.12em] sm:inline">
              {loading ? "AI…" : status?.configured ? "AI 实时" : "演示模式"}
            </span>
          </button>
          <div className="mr-2 hidden items-center gap-2 lg:flex">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-moss opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-moss" />
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
              Shanghai · UTC+8
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="切换深浅色"
          >
            {mounted && resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" strokeWidth={1.7} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.7} />
            )}
          </button>
          <div className="ml-1 grid h-8 w-8 place-items-center rounded-full border border-border bg-secondary text-[11px] font-semibold uppercase text-secondary-foreground">
            Q
          </div>
        </div>
      </div>
    </header>
  );
}
