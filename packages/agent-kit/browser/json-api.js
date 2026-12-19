// Browser client for a CareRoute site's own JSON API.
//
// Every site's page object, bridge reads and booking window use one of these. They all
// run on the site's own origin, so these same-origin calls need no CORS.
//
// Refusals come back as {ok: false, reason, field} with HTTP 200 (or 400 for malformed
// input) and are returned as-is. A network failure or a 5xx throws, which the agent
// runtime reports to the agent as "unknown outcome" — the right meaning when we cannot
// tell what happened.

/**
 * A thin, stateless JSON client bound to one API base URL.
 */
export class JsonApi {
  /**
   * @param {URL | string} base - The API's base URL, ending in "/api/".
   * @param {string} serviceName - For error messages, such as "The clinic".
   */
  constructor(base, serviceName) {
    this.base = new URL(base);
    this.serviceName = serviceName;
  }

  /**
   * GET a route.
   *
   * @param {string} path - The route under /api/.
   */
  get(path) {
    return this.request(path, { method: "GET" });
  }

  /**
   * Read with GET, the input as JSON in the `input` query parameter. Use it for
   * everything that changes nothing (searches, quotes, checks), never with personal data:
   * the input travels in the URL. A read that fails is tried once more, which is harmless.
   *
   * @param {string} path - The route under /api/.
   * @param {object} input - The read's input.
   */
  read(path, input) {
    const url = new URL(path, this.base);
    url.searchParams.set("input", JSON.stringify(input));
    const read = () => this.request(url, { method: "GET" });
    return read().catch(read);
  }

  /**
   * POST a JSON body (writes, and checks that include personal data).
   *
   * @param {string} path - The route under /api/.
   * @param {object} body - The JSON body.
   */
  post(path, body) {
    return this.request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  /**
   * Send a request and return its JSON body, refusals included.
   *
   * @param {string} path - The route under /api/.
   * @param {RequestInit} init - Fetch options.
   * @throws {Error} On a network failure or a server error.
   */
  async request(path, init) {
    const response = await fetch(new URL(path, this.base), { ...init, cache: "no-store" });
    const body = await response.json().catch(() => null);
    if (response.status >= 500 || body === null) {
      throw new Error(body?.reason || `${this.serviceName}'s server answered ${response.status}.`);
    }
    return body;
  }
}
