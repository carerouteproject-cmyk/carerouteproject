#!/usr/bin/env node
// Copy the browser code every agent site serves into each app's public/ folder:
//   - Cognizant's runtime, unchanged, into public/runtime/ (the skill forbids edits);
//   - the shared assistant mount, into public/kit/;
//   - the CareRoute accessibility layer, into public/a11y/.
//
// Usage: node scripts/sync-runtime.mjs [app]
// The copies are build artifacts (git-ignored): the sources of truth are the submodule
// and the packages/ folders. Each app runs this before `dev` and `build`.

import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { ROOT, SKILL_DIR, publicDir, selectSites } from "./agent-sites.mjs";

const RUNTIME_SOURCE = path.join(SKILL_DIR, "runtime");
const KIT_SOURCE = path.join(ROOT, "packages", "agent-kit", "browser");
const A11Y_SOURCE = path.join(ROOT, "packages", "a11y", "browser");

if (!existsSync(RUNTIME_SOURCE)) {
  console.error("The Cognizant runtime is missing. Run: git submodule update --init");
  process.exit(1);
}

/**
 * Replace a folder with a fresh copy, so files deleted at the source disappear too.
 *
 * @param {string} source - The folder to copy.
 * @param {string} target - Where the copy goes.
 */
function mirror(source, target) {
  if (!existsSync(source)) {
    return;
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}

for (const site of selectSites(process.argv[2])) {
  const target = publicDir(site);
  mirror(RUNTIME_SOURCE, path.join(target, "runtime"));
  mirror(KIT_SOURCE, path.join(target, "kit"));
  mirror(A11Y_SOURCE, path.join(target, "a11y"));
  console.log(`synced runtime, kit and a11y into apps/${site.app}/public`);
}
