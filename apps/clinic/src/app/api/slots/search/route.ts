/**
 * POST /api/slots/search — free appointment times for a specialty or a doctor.
 *
 * A POST with a JSON body (not a GET with a query string) keeps one validation path
 * with the other routes. It changes nothing.
 */
import { slotSearchSchema } from "@careroute/domain/clinic";
import { guarded, json, parseBody } from "@/server/http";
import { searchSlots } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, slotSearchSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await searchSlots(body.data));
  });
}
