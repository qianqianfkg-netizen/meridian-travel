import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./fonts.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AiProvider } from "@/components/providers/ai-provider";
import { PasscodeProvider } from "@/components/auth/passcode-provider";
import { TopNav } from "@/components/top-nav";
import { Toaster } from "@/components/toaster";

export const metadata: Metadata = {
  title: {
    default: "Meridian · 旅行全生命周期工作台",
    template: "%s · Meridian",
  },
  description:
    "国家风物志、行程造物台、行囊画廊与地球相册。一个极客的旅行全生命周期工作台。",
  applicationName: "Meridian",
  authors: [{ name: "Meridian" }],
  keywords: ["旅行", "行程规划", "MapLibre", "地球相册", "World Briefing"],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f7f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e100f" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <AiProvider>
            <PasscodeProvider>
              <TopNav />
              <main className="pt-16">{children}</main>
              <Toaster />
            </PasscodeProvider>
          </AiProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
