import { NextRequest } from "next/server";
import { TripSchema, type Trip } from "@/types/schema";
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
    const body = (await request.json()) as { patch?: unknown };
    const patch = body.patch as Partial<Trip> | undefined;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      return fail("PATCH 需要 patch 对象", 400);
    }
    if (patch.id && patch.id !== params.id) return fail("行程 ID 不匹配", 400);
    const existing = await getTrip(params.id);
    if (!existing) return fail("行程不存在", 404);
    const allowed = [
      "title", "subtitle", "destination", "country", "status", "cover",
      "startDate", "endDate", "updatedAt",
    ] as const;
    const next = { ...existing };
    for (const key of allowed) {
      if (key in patch) Object.assign(next, { [key]: patch[key] });
    }
    const saved = await upsertTrip(TripSchema.parse(next));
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
