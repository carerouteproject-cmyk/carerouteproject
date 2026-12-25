/**
 * /api/orders/change — move a delivery to another time (the /change page).
 *
 * GET ?input={…} shows it as it is and as it would be; POST moves it. Both need its code.
 */
import { deliveryChangeSchema } from "@careroute/domain/pharmacy";
import { guarded, json, parseBody, parseQuery } from "@/server/http";
import { changeDelivery, previewChange } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const input = parseQuery(request, deliveryChangeSchema);
    return input.ok ? json(await previewChange(input.data)) : input.response;
  });
}

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, deliveryChangeSchema);
    return body.ok ? json(await changeDelivery(body.data)) : body.response;
  });
}
