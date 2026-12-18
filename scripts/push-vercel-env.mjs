#!/usr/bin/env node
// Copies the secrets the partner sites need from the local .env into their Vercel
// projects, without printing them:
//   - DATABASE_URL (Supabase transaction pooler) on clinic, rides and pharmacy;
//   - CRON_SECRET (generated here at random) on the clinic, for its daily slot refresh.
//
// Run it yourself, once you are logged in to the Vercel CLI (npx vercel login):
//   node scripts/push-vercel-env.mjs
// Values go to the CLI through stdin, so they never appear in the command line or logs.
// Run it again after changing the database password; it overwrites the old values.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { ROOT } from "./agent-sites.mjs";

/** Vercel project names of the sites that use the database. */
const DATABASE_PROJECTS = ["riverbend-clinic", "riverbend-rides", "riverbend-pharmacy"];

/** The environments each variable is set for. */
const ENVIRONMENTS = ["production", "preview"];

try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch {
  console.error("No .env at the repository root. Copy .env.example to .env and fill it in first.");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL || "";
if (!databaseUrl.includes(":6543/") || databaseUrl.includes("[YOUR")) {
  console.error("DATABASE_URL in .env must be the Supabase transaction pooler string (port 6543) with your password.");
  process.exit(1);
}

/**
 * Set one sensitive variable on one project and environment, overwriting it.
 *
 * @param {string} project - Vercel project name.
 * @param {string} name - Variable name.
 * @param {string} value - Variable value, passed through stdin.
 * @param {string} environment - production or preview.
 * @returns {boolean} True on success.
 */
function setVariable(project, name, value, environment) {
  const run = spawnSync(
    "npx",
    ["vercel", "env", "add", name, "--environment", environment, "--project", project, "--sensitive", "--force", "--yes"],
    { input: value, encoding: "utf8", shell: process.platform === "win32", cwd: ROOT },
  );
  const ok = run.status === 0;
  console.log(`${ok ? "set" : "FAILED"}  ${name} on ${project} (${environment})`);
  if (!ok) {
    // The CLI's own message; it never contains the value, which went through stdin.
    console.error((run.stderr || run.stdout || "").trim().split("\n").slice(-3).join("\n"));
  }
  return ok;
}

let failed = false;
const cronSecret = randomBytes(32).toString("hex");
for (const environment of ENVIRONMENTS) {
  for (const project of DATABASE_PROJECTS) {
    failed = !setVariable(project, "DATABASE_URL", databaseUrl, environment) || failed;
  }
  failed = !setVariable("riverbend-clinic", "CRON_SECRET", cronSecret, environment) || failed;
}
console.log(failed ? "\nSome variables failed; see above." : "\nDone. Redeploy the three sites so they read the new values.");
process.exit(failed ? 1 : 0);
