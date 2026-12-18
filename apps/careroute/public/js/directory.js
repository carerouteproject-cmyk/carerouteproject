// The roles CareRoute coordinates, and the demo services it connects by default.
//
// A role is a link slot of the careroute_coordinator network (see the .hocon). The
// visitor can bind any role to any Open Agentic Web site; these defaults only make the
// demo work out of the box with the fictional Riverbend sites.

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
  { slot: "other_service", title: "Other service", hint: "Any other agentic website you use" },
];

/** Every slot name, for action schemas. */
export const ROLE_SLOTS = ROLES.map((role) => role.slot);

/**
 * The Riverbend demo sites, by environment. A role missing here starts unconnected.
 * Fill in the production URLs once the sites are deployed (see AGENTS.md, "Status").
 */
const DEMO_SERVICES = {
  local: {
    health_care: "http://clinic.localhost:3001/riverbend_clinic",
    transport: "http://rides.localhost:3002/riverbend_rides",
    pharmacy: "http://pharmacy.localhost:3003/riverbend_pharmacy",
  },
  production: {},
};

/**
 * The demo network URLs for the environment this page runs in.
 *
 * @param {Location} [where] - The page location (defaults to the current one).
 * @returns {Record<string, string>} Network URL by slot.
 */
export function demoServices(where = location) {
  const host = where.hostname;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
  return local ? DEMO_SERVICES.local : DEMO_SERVICES.production;
}
