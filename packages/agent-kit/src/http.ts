/**
 * Route handler helpers shared by every CareRoute site's API.
 *
 * Refusals are answered with HTTP 200 and `{ ok: false, reason, field }`: a refusal is a
 * normal business answer the browser code passes to the visitor or the agent, not a
 * transport failure. Only malformed requests get 400, and unexpected failures 500.
 *
 * Every write goes through parseBody, which also turns away requests from other sites'
 * pages (403), bodies too large for a form (413) and floods from one address (429).
 */
import { NextResponse } from "next/server";
import type { z } from "zod";
import { MAX_WRITES, WINDOW_MS, WriteLimiter, addressOf, isFromOtherSite } from "./write-guard";

/** The largest body a write accepts, in characters. The longest real form is under 2,000. */
const MAX_BODY_LENGTH = 10_000;

/** Options of {@link createRouteHelpers}. */
export interface RouteHelperOptions {
  /** Used in the generic failure message, such as "The clinic". */
  serviceName: string;
  /**
   * Counts one write from an address across every server instance and returns the total in
   * the window, or null when it cannot (countInWindow in @careroute/db). Without it only
   * this instance's own count applies.
   */
  countWrite?: (address: string, windowSeconds: number) => Promise<number | null>;
}

/**
 * Build the JSON, body parsing and error guard helpers for one site.
 *
 * @param options - The site's name for messages.
 */
export function createRouteHelpers({ serviceName, countWrite }: RouteHelperOptions) {
  /**
   * Answer with JSON and no caching: availability changes with every booking.
   *
   * @param body - The JSON body.
   * @param status - The HTTP status.
   */
  function json(body: unknown, status = 200): NextResponse {
    return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  }

  const limiter = new WriteLimiter();

  /**
   * Parse a request body against a schema.
   *
   * @param request - The incoming request.
   * @param schema - The zod schema of the body.
   * @returns The parsed body, or a ready response that says why the request was turned away.
   */
  async function parseBody<T extends z.ZodType>(
    request: Request,
    schema: T,
  ): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }> {
    const refuse = (reason: string, status: number) => ({ ok: false as const, response: json({ ok: false, reason }, status) });
    // Bookings are made on this site's own page or booking window, where the visitor
    // confirms them: another site's page must not be able to send one on its own.
    if (isFromOtherSite(request)) {
      return refuse(`${serviceName} only takes this from its own page.`, 403);
    }
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return refuse("The request body must be JSON.", 415);
    }
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_LENGTH) {
      return refuse("That request is too large.", 413);
    }
    const address = addressOf(request);
    // This instance's own count first: it is free, and it holds if the database is down.
    if (!limiter.allow(address) || ((await countWrite?.(address, WINDOW_MS / 1000)) ?? 0) > MAX_WRITES) {
      return refuse("Too many requests from your connection. Please wait ten minutes and try again.", 429);
    }
    let raw: unknown;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_LENGTH) {
        return refuse("That request is too large.", 413);
      }
      raw = JSON.parse(text);
    } catch {
      return { ok: false, response: json({ ok: false, reason: "The request body must be JSON." }, 400) };
    }
    return validate(raw, schema);
  }

  /**
   * Parse a read request's input: JSON in the `input` query parameter, as JsonApi.read
   * sends it. Reads use GET so that nothing about them looks like a write: the
   * conformance check counts any POST before the visitor's answer as one. Never put
   * personal data in a read's input: it travels in the URL.
   *
   * @param request - The incoming GET request.
   * @param schema - The zod schema of the input.
   * @returns The parsed input, or a ready 400 response that names the first bad field.
   */
  function parseQuery<T extends z.ZodType>(
    request: Request,
    schema: T,
  ): { ok: true; data: z.infer<T> } | { ok: false; response: NextResponse } {
    let raw: unknown;
    try {
      raw = JSON.parse(new URL(request.url).searchParams.get("input") ?? "{}");
    } catch {
      return { ok: false, response: json({ ok: false, reason: "The input parameter must be JSON." }, 400) };
    }
    return validate(raw, schema);
  }

  /**
   * Validate a decoded input against a schema.
   *
   * @param raw - The decoded JSON.
   * @param schema - The zod schema.
   */
  function validate<T extends z.ZodType>(
    raw: unknown,
    schema: T,
  ): { ok: true; data: z.infer<T> } | { ok: false; response: NextResponse } {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.join(".") || undefined;
      const reason = `Invalid ${field ?? "request"}: ${issue?.message ?? "bad value"}.`;
      return { ok: false, response: json(field ? { ok: false, reason, field } : { ok: false, reason }, 400) };
    }
    return { ok: true, data: parsed.data };
  }

  /**
   * Run a handler and turn an unexpected exception into a 500 with no internal details.
   *
   * @param handler - The route's work.
   */
  async function guarded(handler: () => Promise<NextResponse>): Promise<NextResponse> {
    try {
      return await handler();
    } catch (error) {
      console.error("Route failed", error);
      return json({ ok: false, reason: `${serviceName}'s system had a problem. Please try again.` }, 500);
    }
  }

  return { json, parseBody, parseQuery, guarded };
}
