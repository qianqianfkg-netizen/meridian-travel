import type { Metadata } from "next";
import { JourneysClient } from "@/components/journeys/journeys-client";
import { listTrips, storageInfo } from "@/lib/server/trip-store";

export const metadata: Metadata = {
  title: "我的行囊",
  description: "已保存行程的画廊、三合一封面选择器与一键载入工作台。",
};

export const dynamic = "force-dynamic";

export default async function JourneysPage() {
  const [trips, storage] = await Promise.all([
    listTrips(),
    Promise.resolve(storageInfo()),
  ]);
  return (
    <JourneysClient initialTrips={trips} storageMode={storage.mode} />
  );
}
