// Connected services: which agentic website fills each CareRoute role.
//
// The visitor can connect ANY Open Agentic Web site. Connecting reads the site's public
// agent-manifest.json (which the spec requires to allow every origin), picks its network
// and keeps the choice in this browser only. The choice is also written to the runtime's
// browser-local link store (spec §3.3: "a binding supplied at runtime ... is
// caller-owned"), so the assistant reaches that site through the role's link slot. The
// runtime still shows a consent card before it contacts the site for the first time.

import { ROLES, demoServices } from "./directory.js";

/** Where the visitor's connections are kept in this browser. */
const STORAGE_KEY = "careroute.connections.v1";

/** The coordinator's network name, as in agent-manifest.json. */
const NETWORK_NAME = "careroute_coordinator";

/**
 * @typedef {object} Connection
 * @property {string} networkUrl - The site's folder URL, then its network name.
 * @property {string} siteUrl - The site's home page, which the assistant links to.
 * @property {string} label - The site's brand or network name.
 * @property {string} description - What the site says its network does.
 * @property {string[]} sampleQueries - Example requests the site publishes.
 * @property {boolean} sharesActions - True when the site's bridge may share actions.
 * @property {boolean} demo - True for a Riverbend demo default.
 */

/**
 * The runtime's key for a browser-local link (runtime/engine.js, `_linkKey`).
 *
 * @param {string} base - This site's base URL, without a trailing slash.
 * @param {string} slot - The link slot.
 */
function runtimeLinkKey(base, slot) {
  return `nsdeploy-link-v1::${base}::${NETWORK_NAME}::${slot}`;
}

/**
 * Turn what the visitor typed into the site folder and, if given, a network name.
 * Accepts a home page ("https://shop.example/"), a folder or a network URL
 * ("https://shop.example/shop_network").
 *
 * @param {string} raw - The typed address.
 * @returns {{folder: string, networkName: string} | {error: string}}
 */
export function parseSiteAddress(raw) {
  let text = String(raw || "").trim();
  if (text && !/^[a-z]+:\/\//i.test(text)) {
    text = `https://${text}`;
  }
  let url;
  try {
    url = new URL(text);
  } catch {
    return { error: "Enter the site's web address, such as https://clinic.example.com" };
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname.endsWith(".localhost");
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    return { error: "The address must start with https://" };
  }
  // A last path segment without a dot or trailing slash may be a network name.
  const parts = url.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  const networkName = !url.pathname.endsWith("/") && last && !last.includes(".") ? last : "";
  if (last.includes(".")) {
    parts.pop();
  } else if (networkName) {
    parts.pop();
  }
  const folder = `${url.origin}/${parts.length ? `${parts.join("/")}/` : ""}`;
  return { folder, networkName };
}

/**
 * Read a site's public agent files and describe the network CareRoute would call.
 *
 * @param {string} raw - The address the visitor typed.
 * @returns {Promise<{ok: true, connection: Connection} | {ok: false, reason: string}>}
 */
export async function inspectSite(raw) {
  const parsed = parseSiteAddress(raw);
  if ("error" in parsed) {
    return { ok: false, reason: parsed.error };
  }
  const first = await inspectFolder(parsed);
  // "https://shop.example/store" may be a folder without its trailing slash.
  if (!first.ok && parsed.networkName) {
    const asFolder = await inspectFolder({ folder: `${parsed.folder}${parsed.networkName}/`, networkName: "" });
    if (asFolder.ok) {
      return asFolder;
    }
  }
  return first;
}

/**
 * Read one folder's agent-manifest.json and pick its network.
 *
 * @param {{folder: string, networkName: string}} parsed - From parseSiteAddress().
 * @returns {Promise<{ok: true, connection: Connection} | {ok: false, reason: string}>}
 */
async function inspectFolder(parsed) {
  let manifest;
  try {
    const response = await fetch(new URL("agent-manifest.json", parsed.folder), {
      cache: "no-store",
      credentials: "omit",
    });
    if (!response.ok) {
      return { ok: false, reason: `That site has no agent-manifest.json (it answered ${response.status}). It may not be an agentic website.` };
    }
    manifest = await response.json();
  } catch {
    return { ok: false, reason: "Could not read that site's agent files. Check the address, or the site may not allow other sites to read them." };
  }
  const networks = Array.isArray(manifest?.networks) ? manifest.networks : [];
  const network = parsed.networkName
    ? networks.find((entry) => entry?.name === parsed.networkName)
    : networks[0];
  if (!network?.name) {
    return { ok: false, reason: "That site publishes no agent network CareRoute can talk to." };
  }
  if (network.name === NETWORK_NAME && new URL(parsed.folder).origin === location.origin) {
    return { ok: false, reason: "That is CareRoute itself." };
  }
  return {
    ok: true,
    connection: {
      networkUrl: `${parsed.folder}${network.name}`,
      siteUrl: parsed.folder,
      label: String(manifest.brand || network.name).slice(0, 80),
      description: String(network.description || "").slice(0, 300),
      sampleQueries: Array.isArray(network.sample_queries) ? network.sample_queries.slice(0, 3).map(String) : [],
      sharesActions: Boolean(manifest.actions?.bridge),
      demo: false,
    },
  };
}

/**
 * The visitor's connected services, kept in this browser.
 */
export class Connections {
  /**
   * @param {object} options
   * @param {string} options.base - This site's base URL (the folder of agent-manifest.json).
   * @param {() => void} options.onChange - Called after every change.
   */
  constructor({ base, onChange }) {
    this.base = base.replace(/\/$/, "");
    this.onChange = onChange;
    /** @type {Record<string, Connection | null>} null means the visitor disconnected it. */
    this.saved = Connections.load();
    /** Demo connections, filled in by loadDemos(). @type {Record<string, Connection>} */
    this.demos = {};
    this.engine = null;
  }

  /** Read the saved connections, ignoring anything malformed. */
  static load() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  }

  /** Save the connections. */
  persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saved));
    } catch {
      // Private browsing may refuse storage; the connections last for this visit.
    }
  }

  /**
   * Describe the demo sites for the roles the visitor has not changed. A demo site that
   * is down is simply left unconnected.
   */
  async loadDemos() {
    const defaults = demoServices();
    await Promise.all(
      Object.entries(defaults).map(async ([slot, url]) => {
        if (Object.hasOwn(this.saved, slot)) {
          return;
        }
        const result = await inspectSite(url);
        if (result.ok) {
          this.demos[slot] = { ...result.connection, demo: true };
        }
      }),
    );
    this.syncRuntime();
    this.onChange();
  }

  /**
   * The connection for a role: the visitor's own, else the demo one.
   *
   * @param {string} slot - The role's slot.
   * @returns {Connection | null}
   */
  get(slot) {
    if (Object.hasOwn(this.saved, slot)) {
      return this.saved[slot];
    }
    return this.demos[slot] || null;
  }

  /** Every role with its connection and whether a demo site exists for it. */
  list() {
    const defaults = demoServices();
    return ROLES.map((role) => ({ ...role, connection: this.get(role.slot), hasDemo: Object.hasOwn(defaults, role.slot) }));
  }

  /**
   * Connect a role to a site the visitor named.
   *
   * @param {string} slot - The role's slot.
   * @param {string} address - What the visitor typed.
   * @returns {Promise<{ok: true, connection: Connection} | {ok: false, reason: string}>}
   */
  async connect(slot, address) {
    if (!ROLES.some((role) => role.slot === slot)) {
      return { ok: false, reason: "Unknown role." };
    }
    const result = await inspectSite(address);
    if (!result.ok) {
      return result;
    }
    this.saved[slot] = result.connection;
    this.persist();
    this.syncRuntime();
    this.onChange();
    return result;
  }

  /**
   * Disconnect a role. The assistant then tells the visitor it is not connected.
   *
   * @param {string} slot - The role's slot.
   */
  disconnect(slot) {
    this.saved[slot] = null;
    this.persist();
    this.syncRuntime();
    this.onChange();
  }

  /**
   * Go back to the demo site for a role.
   *
   * @param {string} slot - The role's slot.
   */
  reset(slot) {
    delete this.saved[slot];
    this.persist();
    this.syncRuntime();
    this.onChange();
  }

  /**
   * Hand the running engine over, so changes reach the live session too.
   *
   * @param {object} engine - The runtime engine.
   */
  attach(engine) {
    this.engine = engine;
    this.syncRuntime();
  }

  /**
   * Write every role's binding where the runtime looks for it: its browser-local link
   * store, and the live network when the assistant already runs. An unconnected role
   * has no binding, so the runtime asks this page (see site.js, onLinkRequired), which
   * answers that the role is not connected.
   */
  syncRuntime() {
    const network = this.engine?.top?.network;
    for (const { slot } of ROLES) {
      const connection = this.get(slot);
      const key = runtimeLinkKey(this.base, slot);
      try {
        if (connection) {
          localStorage.setItem(key, connection.networkUrl);
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        // Without storage the live network below still gets the binding.
      }
      if (network?.links) {
        if (connection) {
          network.setLink(slot, connection.networkUrl);
          this.engine.runtimeAllowedPeers?.add(new URL(connection.networkUrl).origin);
        } else {
          delete network.links[slot];
        }
      }
    }
  }
}
