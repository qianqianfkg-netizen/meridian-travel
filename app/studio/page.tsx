import type { Metadata } from "next";
import { cookies } from "next/headers";
import { StudioClient } from "@/components/studio/studio-client";
import {
  PASSCODE_COOKIE,
  configuredPasscode,
  isSessionTokenValid,
} from "@/lib/auth/passcode";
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
  const passcode = configuredPasscode();
  const unlocked =
    !passcode ||
    (await isSessionTokenValid(
      (await cookies()).get(PASSCODE_COOKIE)?.value,
      passcode,
    ));
  const requested = searchParams?.trip;
  const trip = !unlocked
    ? makeKyotoTrip()
    : (requested ? await getTrip(requested) : null) ??
      (await getTrip("trip-kyoto-autumn")) ??
      makeKyotoTrip();
  const storage = storageInfo();

  return <StudioClient initialTrip={trip} storageMode={storage.mode} />;
}
