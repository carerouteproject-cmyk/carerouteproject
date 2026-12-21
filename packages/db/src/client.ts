/**
 * The server-only Postgres client.
 *
 * Only Next.js route handlers and server components import this module: the browser
 * never talks to the database. Agents run in the visitor's browser and reach data
 * through each site's public API routes, which apply the business rules.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as clinicTables from "./schema/clinic";
import * as pharmacyTables from "./schema/pharmacy";
import * as transportTables from "./schema/transport";

/** Every table, flattened, as Drizzle's relational API expects. */
const schema = { ...clinicTables, ...transportTables, ...pharmacyTables };

/** The typed database handle. */
export type Database = PostgresJsDatabase<typeof schema>;

// Reuse one client per server instance. Next.js dev mode reloads modules, so the client
// is kept on globalThis to avoid opening a new pool on every reload.
const globalForDb = globalThis as typeof globalThis & { careRouteDb?: Database };

/**
 * Get the shared database client, creating it on first use.
 *
 * DATABASE_URL must be the Supabase *transaction* pooler string (port 6543) on Vercel:
 * serverless functions open many short connections, which the pooler absorbs.
 */
export function getDb(): Database {
  if (globalForDb.careRouteDb) {
    return globalForDb.careRouteDb;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }
  // The transaction pooler does not support prepared statements.
  // The local PGlite server accepts 10 connections and resets the rest, and three sites
  // share it: 3 each (plus one for a migration) always fit.
  const isLocal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  const sqlClient = postgres(url, { prepare: false, max: isLocal ? 3 : 5 });
  globalForDb.careRouteDb = drizzle(sqlClient, { schema });
  return globalForDb.careRouteDb;
}
