/**
 * GET /api/cron/refresh-slots — the clinic's nightly job (Vercel Cron, see vercel.json).
 *
 * Adds the appointment slots of new calendar days, so the demo always has free times, and
 * erases the personal details of appointments that are over. Running it again is harmless.
 */
import { personalDetailsLimit, runNightly } from "@careroute/agent-kit/nightly";
import { forgetOldCounters, getDb } from "@careroute/db";
import { seedClinic } from "@careroute/db/seed/clinic";
import { erasePersonalDetails } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return runNightly(request, async () => {
    await seedClinic(getDb());
    await erasePersonalDetails(personalDetailsLimit());
    await forgetOldCounters();
  });
}
