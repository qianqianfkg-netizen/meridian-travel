import type { Metadata } from "next";
import { StudioClient } from "@/components/studio/studio-client";
import { getTrip, storageInfo } from "@/lib/server/trip-store";
import { makeKyotoTrip } from "@/lib/seed";

export const metadata: Metadata = {
  title: "造物工作台",
  description: "原子素材库、多日拖拽时间轴与 MapLibre 实时路线图。",
};

export const dynamic = "force-dynamic";

export default async function StudioPage({
  searchParams,
}: {
  searchParams?: { trip?: string };
}) {
  const requested = searchParams?.trip;
  const trip =
    (requested ? await getTrip(requested) : null) ??
    (await getTrip("trip-kyoto-autumn")) ??
    makeKyotoTrip();
  const storage = storageInfo();

  return <StudioClient initialTrip={trip} storageMode={storage.mode} />;
}
