// The registry of CareRoute agent sites: one entry per Next.js app.
// The root scripts read it, so adding a fifth site is one line here plus its app folder.

import path from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Cognizant's agentify-website skill, pinned as a git submodule. */
export const SKILL_DIR = path.join(ROOT, "vendor", "agentic-web", "skills", "agentify-website");

/**
 * Every site: its app folder name, its network name (the .hocon base name, also used in
 * the network URL), its local dev URL and its production URL on Vercel.
 *
 * The URLs reach the browser code through public/js/site-urls.js, which
 * scripts/sync-runtime.mjs writes before every dev run and build. Sites use them for
 * the partner origins allowed to book (js/partners.js) and CareRoute's demo services.
 * A production URL left null makes that link unavailable in production.
 */
export const SITES = [
  { app: "careroute", network: "careroute_coordinator", port: 3000, localUrl: "http://careroute.localhost:3000", productionUrl: "https://careroute-tau.vercel.app" },
  { app: "clinic", network: "riverbend_clinic", port: 3001, localUrl: "http://clinic.localhost:3001", productionUrl: "https://riverbend-clinic.vercel.app" },
  { app: "transport", network: "riverbend_rides", port: 3002, localUrl: "http://rides.localhost:3002", productionUrl: "https://riverbend-rides.vercel.app" },
  { app: "pharmacy", network: "riverbend_pharmacy", port: 3003, localUrl: "http://pharmacy.localhost:3003", productionUrl: "https://riverbend-pharmacy.vercel.app" },
];

/**
 * Whether this run builds for production: on Vercel, or when asked explicitly.
 * Vercel sets VERCEL=1 on every build.
 */
export function isProductionBuild() {
  return process.env.VERCEL === "1" || process.env.CAREROUTE_URLS === "production";
}

/**
 * Find a site by app name, or every site when the name is missing.
 *
 * @param {string | undefined} app - An app folder name, such as "clinic".
 * @returns {typeof SITES} The matching sites.
 */
export function selectSites(app) {
  if (!app) {
    return SITES;
  }
  const site = SITES.find((entry) => entry.app === app);
  if (!site) {
    throw new Error(`Unknown site "${app}". Known sites: ${SITES.map((entry) => entry.app).join(", ")}.`);
  }
  return [site];
}

/**
 * The public folder of a site's app, where its agent files are served from.
 *
 * @param {{app: string}} site - A site entry.
 */
export function publicDir(site) {
  return path.join(ROOT, "apps", site.app, "public");
}
