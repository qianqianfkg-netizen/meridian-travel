import { NextRequest } from "next/server";
import { TripSchema } from "@/types/schema";
import { handleError, fail, ok } from "@/lib/server/api";
import {
  listTrips,
  storageInfo,
  upsertTrip,
} from "@/lib/server/trip-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const trips = await listTrips();
    return ok({ trips, storage: storageInfo() });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { trip?: unknown };
    const trip = TripSchema.parse(body.trip);
    const saved = await upsertTrip(trip);
    return ok({ trip: saved }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

export function PUT() {
  return fail("请使用 POST 保存行程", 405);
}
