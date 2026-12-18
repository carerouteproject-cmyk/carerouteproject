/**
 * POST /api/orders/preview — check a whole order without placing it. The confirmation dialog and the partner window call it first.
 */
import { orderSchema } from "@careroute/domain/pharmacy";
import { guarded, json, parseBody } from "@/server/http";
import { previewOrder } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, orderSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await previewOrder(body.data));
  });
}
