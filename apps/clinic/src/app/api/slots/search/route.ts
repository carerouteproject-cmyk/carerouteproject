/**
 * GET /api/slots/search?input={...} — free appointment times for a specialty or a doctor.
 *
 * A read, so a GET: the input is JSON in the `input` query parameter (JsonApi.read). It
 * changes nothing.
 */
import { slotSearchSchema } from "@careroute/domain/clinic";
import { guarded, json, parseQuery } from "@/server/http";
import { searchSlots } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const body = parseQuery(request, slotSearchSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await searchSlots(body.data));
  });
}
