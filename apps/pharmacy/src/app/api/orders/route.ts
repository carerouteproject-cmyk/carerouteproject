/**
 * POST /api/orders — place an order.
 *
 * Callers: the pharmacy page's own form, its assistant (after the visitor confirms in
 * the dialog) and the order window partner sites open. All share these rules.
 */
import { orderSchema } from "@careroute/domain/pharmacy";
import { guarded, json, parseBody } from "@/server/http";
import { placeOrder } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, orderSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await placeOrder(body.data));
  });
}
