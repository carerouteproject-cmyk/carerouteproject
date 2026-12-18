/**
 * GET /api/appointments/check?input={"slotId":...,"accessNeeds":[...]} — can this slot
 * still be booked, and what would the booking look like?
 *
 * The confirmation dialog and the partner booking window call it before the visitor is
 * asked, so they never offer a booking the clinic would refuse. It is a read with no
 * personal data (the input travels in the URL); the booking itself checks the name and
 * phone. It changes nothing.
 */
import { slotCheckSchema } from "@careroute/domain/clinic";
import { guarded, json, parseQuery } from "@/server/http";
import { checkSlot } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const input = parseQuery(request, slotCheckSchema);
    if (!input.ok) {
      return input.response;
    }
    return json(await checkSlot(input.data));
  });
}
