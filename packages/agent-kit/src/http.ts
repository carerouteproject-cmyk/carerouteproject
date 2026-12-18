/**
 * Route handler helpers shared by every CareRoute site's API.
 *
 * Refusals are answered with HTTP 200 and `{ ok: false, reason, field }`: a refusal is a
 * normal business answer the browser code passes to the visitor or the agent, not a
 * transport failure. Only malformed requests get 400, and unexpected failures 500.
 */
import { NextResponse } from "next/server";
import type { z } from "zod";

/** Options of {@link createRouteHelpers}. */
export interface RouteHelperOptions {
  /** Used in the generic failure message, such as "The clinic". */
  serviceName: string;
}

/**
 * Build the JSON, body parsing and error guard helpers for one site.
 *
 * @param options - The site's name for messages.
 */
export function createRouteHelpers({ serviceName }: RouteHelperOptions) {
  /**
   * Answer with JSON and no caching: availability changes with every booking.
   *
   * @param body - The JSON body.
   * @param status - The HTTP status.
   */
  function json(body: unknown, status = 200): NextResponse {
    return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  }

  /**
   * Parse a request body against a schema.
   *
   * @param request - The incoming request.
   * @param schema - The zod schema of the body.
   * @returns The parsed body, or a ready 400 response that names the first bad field.
   */
  async function parseBody<T extends z.ZodType>(
    request: Request,
    schema: T,
  ): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }> {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return { ok: false, response: json({ ok: false, reason: "The request body must be JSON." }, 400) };
    }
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

  return { json, parseBody, guarded };
}
