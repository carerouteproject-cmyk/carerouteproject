/**
 * GET /api/cron/refresh-slots — adds the appointment slots for new calendar days.
 *
 * The demo must always show free times, so Vercel Cron calls this once a day (see
 * vercel.json). The seed keeps existing rows, so running it again is harmless.
 * Vercel sends `Authorization: Bearer <CRON_SECRET>` when the CRON_SECRET environment
 * variable is set on the project; anyone else gets 401.
 */
import { getDb } from "@careroute/db";
import { seedClinic } from "@careroute/db/seed/clinic";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, reason: "Not allowed." }, { status: 401 });
  }
  await seedClinic(getDb());
  return Response.json({ ok: true });
}
