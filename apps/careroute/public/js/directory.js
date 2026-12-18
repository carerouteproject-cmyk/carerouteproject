// The roles CareRoute coordinates, and the demo services it connects by default.
//
// A role is a link slot of the careroute_coordinator network (see the .hocon). The
// visitor can bind any role to any Open Agentic Web site; these defaults only make the
// demo work out of the box with the fictional Riverbend sites.

import { SITE_URLS } from "./site-urls.js";

/**
 * @typedef {object} Role
 * @property {string} slot - The link slot name, which is also the model's tool name.
 * @property {string} title - Short readable name.
 * @property {string} hint - What kind of site fits this role.
 */

/** @type {Role[]} Every role, in the order an errand usually runs. */
export const ROLES = [
  { slot: "health_care", title: "Health care", hint: "A clinic, doctor's office or hospital" },
  { slot: "transport", title: "Transport", hint: "Rides, accessible vans or community transport" },
  { slot: "pharmacy", title: "Pharmacy", hint: "Medicines and health products, pickup or delivery" },
  { slot: "medication_safety", title: "Medication safety", hint: "Checks medicines for interactions and recalls" },
  { slot: "other_service", title: "Other service", hint: "Any other agentic website you use" },
];

/** Every slot name, for action schemas. */
export const ROLE_SLOTS = ROLES.map((role) => role.slot);

/**
 * The Riverbend demo sites by role, described here rather than read from their
 * agent-manifest.json: CareRoute must not contact a partner before the visitor agrees
 * (spec §3.2), and loading the panel is not agreement. The runtime's consent card still
 * asks before the first real call.
 */
const DEMO_SITES = {
  health_care: {
    app: "clinic",
    label: "Riverbend Health Clinic",
    description: "Doctors, step-free rooms and appointment booking.",
  },
  transport: {
    app: "transport",
    label: "Riverbend Rides",
    description: "Rides across Riverbend, including wheelchair-accessible vans, with arrive-by planning.",
  },
  pharmacy: {
    app: "pharmacy",
    label: "Riverbend Pharmacy",
    description: "Medicines and health products, for pickup or home delivery.",
  },
};

/**
 * Real sites by other teams, connected by default. RxGuard Commons checks medicine names
 * against interaction tables and live U.S. FDA data; it shares read-only actions with
 * any site.
 */
const EXTERNAL_SITES = {
  medication_safety: {
    networkUrl: "https://ihnpop.github.io/rxguard-commons/rxguard_commons.network.json",
    siteUrl: "https://ihnpop.github.io/rxguard-commons/",
    label: "RxGuard Commons",
    description: "Checks medicines for interactions, FDA recalls and boxed warnings. Built by another Open Agentic Web team.",
  },
};

/**
 * The demo connections for this build (local or production URLs, from the generated
 * site-urls.js). A role without a demo site starts unconnected.
 *
 * @returns {Record<string, import("./connections.js").Connection>} Connection by slot.
 */
export function demoServices() {
  const services = {};
  for (const [slot, site] of Object.entries(DEMO_SITES)) {
    const urls = SITE_URLS[site.app];
    if (urls) {
      services[slot] = {
        networkUrl: urls.network,
        siteUrl: `${urls.origin}/`,
        label: site.label,
        description: site.description,
        sampleQueries: [],
        sharesActions: true,
        demo: true,
      };
    }
  }
  for (const [slot, site] of Object.entries(EXTERNAL_SITES)) {
    services[slot] = { ...site, sampleQueries: [], sharesActions: true, demo: true };
  }
  return services;
}
