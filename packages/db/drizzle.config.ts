/**
 * drizzle-kit configuration: generates SQL migrations from the TypeScript schema and
 * applies them to the Supabase Postgres database.
 *
 * Use the Supabase *session* pooler or direct connection string here (port 5432):
 * migrations need a session, which the transaction pooler does not keep.
 */
import { defineConfig } from "drizzle-kit";

const migrationUrl = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
if (!migrationUrl) {
  throw new Error("Set DATABASE_MIGRATION_URL (or DATABASE_URL) to run migrations. See .env.example.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "../../supabase/migrations",
  // Each service owns its own Postgres schema; drizzle-kit manages only these.
  schemaFilter: ["clinic", "transport", "pharmacy"],
  dbCredentials: { url: migrationUrl },
  strict: true,
  verbose: true,
});
