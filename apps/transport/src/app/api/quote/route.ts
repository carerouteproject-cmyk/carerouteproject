/**
 * POST /api/quote — price a ride and check a vehicle is free. Changes nothing.
 *
 * Takes zones, never addresses, so partner sites' agents can plan rides without
 * personal data.
 */
import { rideQuoteSchema } from "@careroute/domain/transport";
import { guarded, json, parseBody } from "@/server/http";
import { quoteRide } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, rideQuoteSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await quoteRide(body.data));
  });
}
