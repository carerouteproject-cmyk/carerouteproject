// The partner sites allowed to make writes on this site through its bridge, as exact
// origins with the port. Never "*" for a write.
//
// The origins come from scripts/agent-sites.mjs through the generated site-urls.js, so
// local builds allow CareRoute's local origin and Vercel builds its production origin.

import { SITE_URLS } from "./site-urls.js";

export const WRITE_CALLERS = [SITE_URLS.careroute?.origin].filter(Boolean);

/** Reads that return only what the public page shows may be shared with every site. */
export const EVERY_SITE = ["*"];
