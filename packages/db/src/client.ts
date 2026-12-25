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
import * as guardTables from "./schema/guard";
import * as pharmacyTables from "./schema/pharmacy";
import * as transportTables from "./schema/transport";

/** Every table, flattened, as Drizzle's relational API expects. */
const schema = { ...clinicTables, ...transportTables, ...pharmacyTables, ...guardTables };

/** The typed database handle. */
export type Database = PostgresJsDatabase<typeof schema>;

// Reuse one client per server instance. Next.js dev mode reloads modules, so the client
// is kept on globalThis to avoid opening a new pool on every reload, with the settings it
// was made with: when those change, a running dev server makes a new one.
const globalForDb = globalThis as typeof globalThis & { careRouteDbClient?: { db: Database; settings: string } };

/**
 * Get the shared database client, creating it on first use.
 *
 * DATABASE_URL must be the Supabase *transaction* pooler string (port 6543) on Vercel:
 * serverless functions open many short connections, which the pooler absorbs.
 */
export function getDb(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }
  // The transaction pooler does not support prepared statements.
  // The local PGlite server is one session shared by every connection: two queries at once
  // mix their parameters ("bind message supplies 2 parameters, but ... requires 3"). One
  // connection keeps a site's queries in line. Real Postgres has no such limit.
  const isLocal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  const max = isLocal ? 1 : 5;
  const settings = `${url} ${max}`;
  const kept = globalForDb.careRouteDbClient;
  if (kept?.settings === settings) {
    return kept.db;
  }
  const db = drizzle(postgres(url, { prepare: false, max }), { schema });
  globalForDb.careRouteDbClient = { db, settings };
  return db;
}
