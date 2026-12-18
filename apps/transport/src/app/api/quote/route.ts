/**
 * GET /api/quote?input={...} — price a ride and check a vehicle is free. Changes nothing.
 *
 * Takes zones, never addresses, so partner sites' agents can plan rides without
 * personal data.
 */
import { rideQuoteSchema } from "@careroute/domain/transport";
import { guarded, json, parseQuery } from "@/server/http";
import { quoteRide } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const body = parseQuery(request, rideQuoteSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await quoteRide(body.data));
  });
}
