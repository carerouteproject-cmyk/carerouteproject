/**
 * Guards for the requests that write: who sent them, and how many.
 *
 * The sites have no accounts, by design: anyone may book. These guards keep that from
 * being abused by another site's page or by one script that takes every free slot.
 */

/** How many writes one address may make in a window. A family's whole errand is three. */
export const MAX_WRITES = 20;

/** The window, in milliseconds. */
export const WINDOW_MS = 10 * 60_000;

/** Most addresses remembered at once, so a flood cannot fill the memory. */
const MAX_ADDRESSES = 5_000;

/**
 * Whether a browser sent this request from another site's page.
 *
 * Browsers set both headers and a page cannot change them. Requests with neither (a
 * script outside a browser) pass: they carry no visitor's session to abuse.
 *
 * @param request - The incoming request.
 */
export function isFromOtherSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) {
    return site !== "same-origin" && site !== "none";
  }
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    // "null" and anything malformed is not this site's page.
    return true;
  }
}

/**
 * The sender's network address. Vercel writes these headers itself, so a sender cannot
 * choose them there.
 *
 * @param request - The incoming request.
 */
export function addressOf(request: Request): string {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * Counts writes per address, in memory only: addresses are never stored or logged. Each
 * server instance counts on its own, so this slows a script down; it is not a wall.
 */
export class WriteLimiter {
  private readonly writes = new Map<string, number[]>();

  /**
   * Count one write, unless the address has used up its share.
   *
   * @param address - The sender's address.
   * @param now - The current time; injectable for tests.
   * @returns False when the write must be turned away.
   */
  allow(address: string, now: number = Date.now()): boolean {
    const recent = (this.writes.get(address) ?? []).filter((time) => now - time < WINDOW_MS);
    const allowed = recent.length < MAX_WRITES;
    if (allowed) {
      recent.push(now);
    }
    // Set again so the map keeps the most recent senders last.
    this.writes.delete(address);
    this.writes.set(address, recent);
    if (this.writes.size > MAX_ADDRESSES) {
      this.writes.delete(this.writes.keys().next().value as string);
    }
    return allowed;
  }
}
