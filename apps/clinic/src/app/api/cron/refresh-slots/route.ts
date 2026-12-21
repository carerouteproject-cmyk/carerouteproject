/**
 * GET /api/cron/refresh-slots — adds the appointment slots for new calendar days.
 *
 * The demo must always show free times, so Vercel Cron calls this once a day (see
 * vercel.json). The seed keeps existing rows, so running it again is harmless.
 * Vercel sends `Authorization: Bearer <CRON_SECRET>` when the CRON_SECRET environment
 * variable is set on the project; anyone else gets 401.
 */
import { timingSafeEqual } from "node:crypto";
import { getDb } from "@careroute/db";
import { seedClinic } from "@careroute/db/seed/clinic";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isSame(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ ok: false, reason: "Not allowed." }, { status: 401 });
  }
  await seedClinic(getDb());
  return Response.json({ ok: true });
}

/**
 * Compare two texts in constant time, so the answer's delay says nothing about the secret.
 *
 * @param given - What the request sent.
 * @param expected - The right value.
 */
function isSame(given: string, expected: string): boolean {
  const [a, b] = [Buffer.from(given), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}
