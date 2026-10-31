import { NextRequest } from "next/server";
import { TripSchema } from "@/types/schema";
import { handleError, fail, ok } from "@/lib/server/api";
import { deleteTrip, getTrip, upsertTrip } from "@/lib/server/trip-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: { id: string } };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const trip = await getTrip(params.id);
    if (!trip) return fail("行程不存在", 404);
    return ok({ trip });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const body = (await request.json()) as { trip?: unknown };
    const trip = TripSchema.parse(body.trip);
    if (trip.id !== params.id) return fail("行程 ID 不匹配", 400);
    const saved = await upsertTrip(trip);
    return ok({ trip: saved });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const removed = await deleteTrip(params.id);
    if (!removed) return fail("行程不存在", 404);
    return ok({ removed: true });
  } catch (error) {
    return handleError(error);
  }
}
