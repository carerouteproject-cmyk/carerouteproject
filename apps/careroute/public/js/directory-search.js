// Finds agentic websites for the Services panel, in Cognizant's public list.
//
// Every business on the list can be found, whoever built it. The list is read only when
// the visitor searches, from GitHub, and what is typed never leaves the browser: the whole
// list is read and searched here. A result is only a suggestion. Connecting one is the
// visitor's click, and CareRoute still asks before it contacts the site.

import { demoServices } from "./directory.js";

const LIST_URL = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";

/** The most results shown. */
const MAX_RESULTS = 10;

/** Words in a search that say nothing about a site. */
const SMALL_WORDS = new Set(["a", "an", "and", "the", "for", "of", "to", "in", "my", "with", "or"]);

/** How long the list is used before it is read again, so new sites appear. */
const FRESH_MS = 10 * 60_000;

/** The most care sites shown before the visitor searches. */
const MAX_CARE_SITES = 15;

/** How long a site may take to answer the compatibility check. */
const CHECK_MS = 10_000;

/** Our own sites. They come from directory.js, first, so their rows on the list are skipped. */
const OWN_SITES = /careroute-tau|riverbend-(clinic|rides|pharmacy)/;

/**
 * What each role's sites say about themselves. The role with the most different words wins.
 * A site needs one of these to count as related to a care errand.
 */
const ROLE_WORDS = {
  medication_safety: /\b(medication|drug[- ]?(drug|interaction|safety)s?|medicine recalls?|recalls?.{0,40}(fda|drug|medicine|device)|openfda|dosing|prescribed|new medicine)\b/gi,
  pharmacy: /\b(pharmacy|pharmacies|prescriptions?|medicines? delivery|health products)\b/gi,
  health_care: /\b(clinic|clinics|doctors?|hospitals?|appointments? with|telehealth|dentist|patients?|physiotherapy|health insurance)\b/gi,
  transport: /\b(wheelchair|accessible (transport|rides?|transit|outings?|venues?)|paratransit|lift-equipped|step-free|ride service)\b/gi,
  care_support: /\b(caregivers?|elder[- ]?care|older (people|adults|person)|respite|day ?care|home care|hearing|low[- ]vision|screen reader|blind users|motor disabilit(y|ies)|disabled)\b/gi,
  benefits: /\b(carebenefits|medicaid|medicare|benefits? (screening|programs?|programmes?)|medical bills?|hospital bills?|no surprises act)\b/gi,
  documents: /\b(lab reports?|plain words|discharge (papers|letters?)|explains? (bank )?letters?)\b/gi,
};

/** @typedef {{name: string, url: string, description: string}} ListedSite */

/** @type {{readAt: number, sites: Promise<ListedSite[]>} | null} */
let list = null;

/** @type {Map<string, Promise<{ok: boolean, reason: string}>>} */
const checks = new Map();

/**
 * Read the rows of the list's table: | URL | Name | Description | Team | Agent URL |.
 *
 * @param {string} markdown
 * @returns {ListedSite[]}
 */
export function parseList(markdown) {
  return markdown.split("\n").flatMap((line) => {
    const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim());
    const url = cells[1]?.replace(/^<|>$/g, "");
    if (!/^https:\/\/\S+$/.test(url ?? "") || !cells[2] || OWN_SITES.test(url)) {
      return [];
    }
    return [{ url, name: cells[2].slice(0, 80), description: (cells[3] ?? "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") }];
  });
}

/**
 * The role a site fits, from its own words, or null when it is not about care.
 *
 * @param {ListedSite} site
 * @returns {{slot: string, points: number} | null}
 */
export function roleOf({ name, description }) {
  const words = `${name}. ${description}`;
  const [best] = Object.entries(ROLE_WORDS)
    .map(([slot, pattern]) => ({ slot, points: new Set((words.match(pattern) ?? []).map((word) => word.toLowerCase())).size + (name.match(pattern) ? 1 : 0) }))
    .sort((a, b) => b.points - a.points);
  // Among related sites, those named after care come first.
  return best.points ? { ...best, points: best.points + (/care|med|rx|health|access|recall/i.test(name) ? 1 : 0) } : null;
}

/**
 * The sites that fit the words best.
 *
 * @param {ListedSite[]} sites
 * @param {string} words
 * @returns {ListedSite[]}
 */
export function rank(sites, words) {
  const wanted = words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !SMALL_WORDS.has(word))
    // "bills" also finds "bill".
    .map((word) => (word.length > 3 ? word.replace(/s$/, "") : word));
  const score = ({ name, description }) =>
    wanted.reduce((total, word) => total + (name.toLowerCase().includes(word) ? 3 : 0) + (description.toLowerCase().includes(word) ? 1 : 0), 0);
  return sites
    .map((site) => ({ site, points: score(site) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, MAX_RESULTS)
    .map(({ site }) => site);
}

/** A description of at most 170 characters, cut between words. */
function shorten(text) {
  const plain = text.replace(/`/g, "");
  return plain.length <= 170 ? plain : `${plain.slice(0, 170).replace(/[\s,;:(]+\S*$/, "")}…`;
}

/** The Riverbend demo sites, which come before the other teams' sites. */
function ownSites() {
  return Object.entries(demoServices())
    .filter(([, service]) => !service.external)
    .map(([slot, { label, siteUrl, description }]) => ({ name: label, url: siteUrl, description, slot, own: true }));
}

/** Read the list, or use it again while it is fresh. */
function readList() {
  if (!list || Date.now() - list.readAt > FRESH_MS) {
    const sites = fetch(LIST_URL, { credentials: "omit", cache: "no-cache", signal: AbortSignal.timeout(15_000) }).then(async (response) => {
      if (!response.ok) throw new Error(`The list answered ${response.status}.`);
      return parseList(await response.text());
    });
    list = { readAt: Date.now(), sites };
  }
  return list.sites;
}

/**
 * Search the public list, or show its sites about care when there are no words.
 *
 * @param {string} words - What the visitor is looking for, or "".
 * @returns {Promise<{ok: true, total: number, sites: Array<ListedSite & {slot: string, own?: boolean}>} | {ok: false, reason: string}>}
 */
export async function searchSites(words) {
  try {
    const sites = await readList();
    const found = words.trim()
      ? rank(sites, words)
      : sites
          .map((site) => ({ site, points: roleOf(site)?.points ?? 0 }))
          .filter(({ points }) => points > 0)
          .sort((a, b) => b.points - a.points)
          .slice(0, MAX_CARE_SITES)
          .map(({ site }) => site);
    const ours = words.trim() ? rank(ownSites(), words) : ownSites();
    return {
      ok: true,
      total: sites.length,
      sites: [...ours, ...found.map((site) => ({ ...site, description: shorten(site.description), slot: roleOf(site)?.slot ?? "other_service" }))],
    };
  } catch {
    list = null;
    return { ok: false, reason: "The public list could not be read. Try again, or paste a site's address." };
  }
}

/**
 * Whether CareRoute could work with a site now: it answers, its files may be read by other
 * sites, and the runtime finds no error in its network. Reads public files only; the
 * site's agents do not run and nothing about the visitor is sent.
 *
 * @param {string} url - The site's address.
 * @returns {Promise<{ok: boolean, reason: string}>}
 */
export function checkSite(url) {
  if (!checks.has(url)) {
    checks.set(url, readAndCheck(url).catch(() => ({ ok: false, reason: "It does not answer other sites." })));
  }
  return checks.get(url);
}

/** @param {string} url */
async function readAndCheck(url) {
  const read = async (address) => {
    const response = await fetch(address, { credentials: "omit", signal: AbortSignal.timeout(CHECK_MS) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  };
  const folder = new URL("./", url);
  const manifest = await read(new URL("agent-manifest.json", folder));
  const entry = manifest?.networks?.[0];
  if (!entry?.name || !entry.hocon) {
    return { ok: false, reason: "It publishes no agent network." };
  }
  const { AgentNetwork, validateNetwork } = await import("../runtime/kernel.js");
  const network = new AgentNetwork(await read(new URL(entry.hocon, folder)), entry.name);
  return validateNetwork(network).errors.length ? { ok: false, reason: "Its agent network has errors." } : { ok: true, reason: "" };
}
