/**
 * GET /api/bookings/status?input={"code":"…"} — when a booking is now, with a signed
 * receipt. Any site may ask, but only with the code; the answer holds nothing personal.
 */
import { bookingStatus, bookingStatusSchema } from "@careroute/agent-kit/bookings";
import { guarded, parseQuery } from "@/server/http";
import { findBooking } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const input = parseQuery(request, bookingStatusSchema);
    return input.ok ? bookingStatus(request, await findBooking(input.data.code)) : input.response;
  });
}
