/**
 * Limits that hold across every server instance, counted in Postgres.
 *
 * A network address is never stored: the key is its HMAC with a secret only the server
 * has, and rows older than a day are deleted by the nightly job.
 */
import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { getDb } from "./client";
import { counters } from "./schema/guard";

/**
 * Add to a counter and return its total in the current window.
 *
 * @param limit - The limit's name, such as "clinic-writes".
 * @param who - Who is counted, such as a network address; hashed before it is stored.
 * @param windowSeconds - The window's length; windows start at fixed times.
 * @param amount - How much to add.
 * @param now - The current instant; injectable for tests.
 * @returns The total, or null when it cannot be counted: a limit must not stop the service.
 */
export async function countInWindow(limit: string, who: string, windowSeconds: number, amount = 1, now: Date = new Date()): Promise<number | null> {
  const secret = process.env.DATABASE_URL;
  if (!secret) {
    return null;
  }
  const length = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / length) * length);
  const key = `${limit}:${createHmac("sha256", secret).update(who).digest("base64url")}`;
  try {
    const [row] = await getDb()
      .insert(counters)
      .values({ key, windowStart, hits: amount })
      .onConflictDoUpdate({ target: [counters.key, counters.windowStart], set: { hits: sql`${counters.hits} + ${amount}` } })
      .returning({ hits: counters.hits });
    return row?.hits ?? null;
  } catch (error) {
    // The message only: a driver error can carry the query's values.
    console.error("A shared limit could not be counted:", error instanceof Error ? error.name : "unknown error");
    return null;
  }
}

/** Delete the counters of past windows. */
export async function forgetOldCounters(now: Date = new Date()): Promise<void> {
  await getDb().delete(counters).where(lt(counters.windowStart, new Date(now.getTime() - 24 * 3_600_000)));
}
