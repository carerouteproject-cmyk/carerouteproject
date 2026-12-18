#!/usr/bin/env node
// Build each site's agent network with Cognizant's own build script.
//
// It turns public/<network>.hocon into public/<network>.network.json with the runtime's
// parser, validates it against the manifest, and writes the bridge and discovery files.
//
// Usage: node scripts/build-agents.mjs [app] [--check]
//   --check  validate only and fail on stale generated files (used by `prebuild`).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { SKILL_DIR, publicDir, selectSites } from "./agent-sites.mjs";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const app = args.find((arg) => !arg.startsWith("--"));
const buildScript = path.join(SKILL_DIR, "scripts", "build_network.mjs");

let failed = false;
for (const site of selectSites(app)) {
  const folder = publicDir(site);
  const hocon = path.join(folder, `${site.network}.hocon`);
  if (!existsSync(hocon)) {
    console.warn(`skip apps/${site.app}: no ${site.network}.hocon yet`);
    continue;
  }
  const command = [buildScript, hocon, "--manifest", path.join(folder, "agent-manifest.json")];
  if (checkOnly) {
    command.push("--check");
  }
  console.log(`\n== ${site.app} (${site.network}) ==`);
  const run = spawnSync(process.execPath, command, { stdio: "inherit" });
  if (run.status !== 0) {
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
