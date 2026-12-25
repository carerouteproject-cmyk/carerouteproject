/**
 * GET /api/cron/nightly — the nightly job (Vercel Cron, see vercel.json).
 *
 * Erases the personal details of rides that are over. Running it again is harmless.
 */
import { personalDetailsLimit, runNightly } from "@careroute/agent-kit/nightly";
import { erasePersonalDetails } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return runNightly(request, async () => {
    await erasePersonalDetails(personalDetailsLimit());
  });
}
