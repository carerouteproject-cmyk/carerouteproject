/**
 * Shared counters, in their own Postgres schema "guard".
 *
 * Every server instance adds to the same rows, so a limit holds across all of them. A key
 * is a keyed hash (see counters.ts): no network address is ever stored.
 */
import { integer, pgSchema, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const guardSchema = pgSchema("guard");

/** How often something happened in a fixed window of time. */
export const counters = guardSchema.table(
  "counters",
  {
    /** What is counted: a limit's name and a keyed hash of who. */
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    hits: integer("hits").notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);
