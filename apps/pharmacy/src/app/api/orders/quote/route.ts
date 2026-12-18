/**
 * POST /api/orders/quote — price and schedule an order and check stock. Changes nothing.
 */
import { orderQuoteSchema } from "@careroute/domain/pharmacy";
import { guarded, json, parseBody } from "@/server/http";
import { quoteOrder } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, orderQuoteSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await quoteOrder(body.data));
  });
}
