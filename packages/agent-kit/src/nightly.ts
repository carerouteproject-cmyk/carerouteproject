/**
 * The nightly job every partner site runs through Vercel Cron.
 */
import { timingSafeEqual } from "node:crypto";

/** How many days after a visit, ride or order its personal details are erased. */
export const KEEP_PERSONAL_DETAILS_DAYS = 7;

/** The moment before which a booking's personal details are erased. */
export function personalDetailsLimit(now: Date = new Date()): Date {
  return new Date(now.getTime() - KEEP_PERSONAL_DETAILS_DAYS * 24 * 3_600_000);
}

/**
 * Run a job for Vercel Cron and nobody else. Vercel sends `Authorization: Bearer
 * <CRON_SECRET>` when that variable is set on the project; anyone else gets 401.
 *
 * @param request - The incoming request.
 * @param job - The work.
 */
export async function runNightly(request: Request, job: () => Promise<void>): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isSame(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ ok: false, reason: "Not allowed." }, { status: 401 });
  }
  await job();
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
