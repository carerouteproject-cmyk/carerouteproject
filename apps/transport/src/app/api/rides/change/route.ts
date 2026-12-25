/**
 * /api/rides/change — move a booked ride to another time (the /change page).
 *
 * GET ?input={…} shows it as it is and as it would be; POST moves it. Both need its code.
 */
import { rideChangeSchema } from "@careroute/domain/transport";
import { guarded, json, parseBody, parseQuery } from "@/server/http";
import { changeRide, previewChange } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const input = parseQuery(request, rideChangeSchema);
    return input.ok ? json(await previewChange(input.data)) : input.response;
  });
}

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, rideChangeSchema);
    return body.ok ? json(await changeRide(body.data)) : body.response;
  });
}
