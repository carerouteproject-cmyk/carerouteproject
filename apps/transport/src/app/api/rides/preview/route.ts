/**
 * POST /api/rides/preview — check a whole booking without making it. The confirmation
 * dialog and the partner booking window call it first.
 */
import { rideBookingSchema } from "@careroute/domain/transport";
import { guarded, json, parseBody } from "@/server/http";
import { previewRide } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, rideBookingSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await previewRide(body.data));
  });
}
