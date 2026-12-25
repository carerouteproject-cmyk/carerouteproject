/**
 * GET /api/cron/nightly — the nightly job (Vercel Cron, see vercel.json).
 *
 * Refills the shelves, so test orders never empty them, and erases the personal details of
 * orders that are over. Running it again is harmless.
 */
import { personalDetailsLimit, runNightly } from "@careroute/agent-kit/nightly";
import { getDb } from "@careroute/db";
import { restockPharmacy } from "@careroute/db/seed/pharmacy";
import { erasePersonalDetails } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return runNightly(request, async () => {
    await restockPharmacy(getDb());
    await erasePersonalDetails(personalDetailsLimit());
  });
}
