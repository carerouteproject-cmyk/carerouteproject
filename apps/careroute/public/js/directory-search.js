// Finds agentic websites for the Services panel, in Cognizant's public list.
//
// Every business on the list can be found, whoever built it. The list is read only when
// the visitor searches, from GitHub, and what is typed never leaves the browser: the whole
// list is read and searched here. A result is only a suggestion. Connecting one is the
// visitor's click, and CareRoute still asks before it contacts the site.

const LIST_URL = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";

/** The most results shown. */
const MAX_RESULTS = 6;

/** Words in a search that say nothing about a site. */
const SMALL_WORDS = new Set(["a", "an", "and", "the", "for", "of", "to", "in", "my", "with", "or"]);

/** @type {Promise<Array<{name: string, url: string, description: string}>> | null} */
let list = null;

/**
 * Read the rows of the list's table: | URL | Name | Description | Team | Agent URL |.
 *
 * @param {string} markdown
 */
export function parseList(markdown) {
  return markdown.split("\n").flatMap((line) => {
    const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim());
    const url = cells[1]?.replace(/^<|>$/g, "");
    if (!/^https:\/\/\S+$/.test(url ?? "") || !cells[2]) {
      return [];
    }
    return [{ url, name: cells[2].slice(0, 80), description: (cells[3] ?? "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").slice(0, 220) }];
  });
}

/**
 * The sites that fit the words best.
 *
 * @param {Array<{name: string, url: string, description: string}>} sites
 * @param {string} words
 */
export function rank(sites, words) {
  const wanted = words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !SMALL_WORDS.has(word));
  const score = ({ name, description }) =>
    wanted.reduce((total, word) => total + (name.toLowerCase().includes(word) ? 3 : 0) + (description.toLowerCase().includes(word) ? 1 : 0), 0);
  return sites
    .map((site) => ({ site, points: score(site) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, MAX_RESULTS)
    .map(({ site }) => site);
}

/**
 * Search the public list.
 *
 * @param {string} words - What the visitor is looking for.
 * @returns {Promise<{ok: true, total: number, sites: Array<{name: string, url: string, description: string}>} | {ok: false, reason: string}>}
 */
export async function searchSites(words) {
  list ??= fetch(LIST_URL, { credentials: "omit", signal: AbortSignal.timeout(15_000) }).then(async (response) => {
    if (!response.ok) throw new Error(`The list answered ${response.status}.`);
    return parseList(await response.text());
  });
  try {
    const sites = await list;
    return { ok: true, total: sites.length, sites: rank(sites, words) };
  } catch {
    list = null;
    return { ok: false, reason: "The public list could not be read. Try again, or paste a site's address." };
  }
}
