#!/usr/bin/env node
// Are the other teams' sites that CareRoute connects by default still there? Reads each
// one's public manifest and network, and fails when a network CareRoute names is missing.
// (RecallDesk went offline for days in December 2026, and nobody noticed at first.)

import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./agent-sites.mjs";

const directory = readFileSync(path.join(ROOT, "apps", "careroute", "public", "js", "directory.js"), "utf8");
const urls = [...directory.matchAll(/networkUrl: "(https:\/\/[^"]+)"/g)].map((match) => match[1]);
let failed = false;
for (const url of urls) {
  const folder = url.slice(0, url.lastIndexOf("/") + 1);
  const name = url.slice(folder.length);
  let problem = "";
  try {
    const manifest = await (await fetch(new URL("agent-manifest.json", folder), { signal: AbortSignal.timeout(15_000) })).json();
    const network = manifest.networks?.find((entry) => entry.name === name);
    if (!network) {
      problem = `does not publish ${name}`;
    } else {
      const file = await fetch(new URL(network.hocon, folder), { signal: AbortSignal.timeout(15_000) });
      problem = file.ok ? "" : `its network file answered ${file.status}`;
    }
  } catch (error) {
    problem = error.message;
  }
  console.log(`${problem ? "DOWN" : "up  "}  ${url}${problem ? `: ${problem}` : ""}`);
  failed ||= Boolean(problem);
}
process.exit(failed ? 1 : 0);
