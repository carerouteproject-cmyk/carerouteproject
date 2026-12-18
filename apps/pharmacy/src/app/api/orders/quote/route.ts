/**
 * GET /api/orders/quote?input={...} — price and schedule an order and check stock. Changes nothing.
 */
import { orderQuoteSchema } from "@careroute/domain/pharmacy";
import { guarded, json, parseQuery } from "@/server/http";
import { quoteOrder } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const body = parseQuery(request, orderQuoteSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await quoteOrder(body.data));
  });
}
