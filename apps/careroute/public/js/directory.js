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
  { slot: "care_support", title: "Care and support", hint: "Day care, respite care, companions or special transport" },
  { slot: "benefits", title: "Benefits", hint: "Public programs that help pay for care" },
  { slot: "documents", title: "Understanding documents", hint: "Explains lab reports, letters and bills" },
  { slot: "outings", title: "Accessible outings", hint: "Checks whether a museum, café or other venue works for a wheelchair" },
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
 * Real sites built by other Open Agentic Web teams, connected by default. Each only reads
 * public information, so nothing is booked or stored there; the consent card still asks
 * before CareRoute contacts one. networkUrl is the site's folder, then its network name,
 * as the runtime's link resolver expects.
 */
const EXTERNAL_SITES = {
  // RecallDesk, not RxGuard Commons: RxGuard's published network fails the runtime's
  // validation when another site loads it (its agents name actions it does not share).
  medication_safety: {
    networkUrl: "https://webinstudio-plugins.github.io/recalldesk/recall_desk",
    siteUrl: "https://webinstudio-plugins.github.io/recalldesk/",
    label: "RecallDesk",
    description: "Checks medicines and medical devices against live U.S. FDA recalls.",
  },
  care_support: {
    networkUrl: "https://careaccess-directory.vercel.app/careaccess_directory",
    siteUrl: "https://careaccess-directory.vercel.app/",
    label: "CareAccess Directory",
    description: "Accessible day care, respite care and lift-equipped transport.",
  },
  benefits: {
    networkUrl: "https://carebenefits-oracle.vercel.app/carebenefits_oracle",
    siteUrl: "https://carebenefits-oracle.vercel.app/",
    label: "CareBenefits Oracle",
    description: "U.S. public programs for older adults, such as Medicaid home care, PACE and veterans' aid.",
  },
  // AccessRelay asks two demo venues of its own (a museum and a café), each after its own
  // consent card. Its bridge shares no actions with CareRoute, so it answers from its
  // instructions and those venues' published access facts.
  outings: {
    networkUrl: "https://coordinator-peach.vercel.app/accessrelay_planner",
    siteUrl: "https://coordinator-peach.vercel.app/",
    label: "AccessRelay",
    description: "Plans outings for wheelchair users: checks a venue's published access facts, such as step-free entrances and door widths.",
  },
  documents: {
    networkUrl: "https://sainath998.github.io/plainly-agent/plainly_document_helper",
    siteUrl: "https://sainath998.github.io/plainly-agent/",
    label: "Plainly",
    description: "Explains lab reports, letters and bills in plain words.",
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
    services[slot] = { ...site, sampleQueries: [], sharesActions: true, demo: true, external: true };
  }
  return services;
}
