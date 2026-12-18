/**
 * POST /api/rides — book a ride.
 *
 * Callers: the rides page's own form, its assistant (after the visitor confirms in the
 * dialog) and the booking window partner sites open. All share these rules.
 */
import { rideBookingSchema } from "@careroute/domain/transport";
import { guarded, json, parseBody } from "@/server/http";
import { bookRide } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, rideBookingSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await bookRide(body.data));
  });
}
