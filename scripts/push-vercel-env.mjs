#!/usr/bin/env node
// Copies the secrets the partner sites need from the local .env into their Vercel
// projects, without printing them:
//   - DATABASE_URL (Supabase transaction pooler) on clinic, rides and pharmacy;
//   - CRON_SECRET (generated here at random) on the same three, for their nightly jobs;
//   - RECEIPT_PRIVATE_JWK (generated here) on the same three, only with --receipt-keys: a new
//     key makes receipts signed with the old one fail their check until they are read again;
//   - with --free-model, FUNDED_MODEL_KEY from .env (an Otari key with a spending limit)
//     on all four sites, and DATABASE_URL on CareRoute, so visitors can chat with no key of their own.
//
// Run it yourself, once you are logged in to the Vercel CLI (npx vercel login):
//   node scripts/push-vercel-env.mjs
// Values go to the CLI through stdin, so they never appear in the command line or logs.
// Run it again after changing the database password; it overwrites the old values.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { ROOT } from "./agent-sites.mjs";
import { newReceiptKey } from "./make-receipt-key.mjs";

/** Vercel project names of the sites that use the database. */
const DATABASE_PROJECTS = ["riverbend-clinic", "riverbend-rides", "riverbend-pharmacy"];

/** CareRoute's own project. */
const COORDINATOR_PROJECT = "careroute";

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
const receiptKeys = process.argv.includes("--receipt-keys") ? Object.fromEntries(DATABASE_PROJECTS.map((project) => [project, newReceiptKey()])) : null;
const fundedKey = process.argv.includes("--free-model") ? process.env.FUNDED_MODEL_KEY : "";
if (fundedKey === undefined) {
  console.error("Put FUNDED_MODEL_KEY in .env first: an Otari key with a low spending limit.");
  process.exit(1);
}
for (const environment of ENVIRONMENTS) {
  for (const project of DATABASE_PROJECTS) {
    failed = !setVariable(project, "DATABASE_URL", databaseUrl, environment) || failed;
    failed = !setVariable(project, "CRON_SECRET", cronSecret, environment) || failed;
    if (receiptKeys) {
      failed = !setVariable(project, "RECEIPT_PRIVATE_JWK", receiptKeys[project], environment) || failed;
    }
  }
  if (fundedKey) {
    for (const project of [COORDINATOR_PROJECT, ...DATABASE_PROJECTS]) {
      failed = !setVariable(project, "FUNDED_MODEL_KEY", fundedKey, environment) || failed;
    }
    failed = !setVariable(COORDINATOR_PROJECT, "DATABASE_URL", databaseUrl, environment) || failed;
  }
}
console.log(failed ? "\nSome variables failed; see above." : "\nDone. Redeploy the sites so they read the new values.");
process.exit(failed ? 1 : 0);
