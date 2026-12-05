import type { Metadata } from "next";
import { BriefingClient } from "@/components/briefing/briefing-client";

export const metadata: Metadata = {
  title: "国家风物志",
  description:
    "从地缘、财政与历史进入一个国家，再回到街角的一杯咖啡。实时双时钟、汇率换算、风俗禁忌与四章深度速写。",
};

export default function BriefingPage({
  searchParams,
}: {
  searchParams?: { c?: string | string[] };
}) {
  const raw = searchParams?.c;
  const firstCode = Array.isArray(raw) ? raw[0] : raw;
  const initialCode = firstCode?.trim().toUpperCase();
  return (
    <BriefingClient initialCode={initialCode?.length === 2 ? initialCode : undefined} />
  );
}
