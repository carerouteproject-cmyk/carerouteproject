/**
 * Public entry point of @careroute/db.
 */
export { getDb, type Database } from "./client";
export { countInWindow, forgetOldCounters } from "./counters";
export * as schema from "./schema";
