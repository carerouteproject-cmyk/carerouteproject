/**
 * POST /api/products/search — find products by words and category. Changes nothing.
 */
import { z } from "zod";
import { guarded, json, parseBody } from "@/server/http";
import { searchProducts } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

const searchSchema = z.object({
  query: z.string().max(80).optional(),
  category: z.string().max(40).optional(),
  /** Exact product ids, for reading products already chosen. */
  ids: z.array(z.string().min(1).max(60)).max(10).optional(),
});

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, searchSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await searchProducts(body.data));
  });
}
