/**
 * POST /api/appointments/preview — the read-only check of a booking.
 *
 * The confirmation dialog and the booking window call it before the visitor confirms,
 * so they never offer a booking the clinic would refuse. It changes nothing.
 */
import { bookingSchema } from "@careroute/domain/clinic";
import { guarded, json, parseBody } from "@/server/http";
import { previewBooking } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, bookingSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await previewBooking(body.data));
  });
}
