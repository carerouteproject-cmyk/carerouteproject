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
  { slot: "other_service", title: "Other service", hint: "Any other agentic website you use" },
];

/** Every slot name, for action schemas. */
export const ROLE_SLOTS = ROLES.map((role) => role.slot);

/** Which Riverbend site fills each role in the demo. */
const DEMO_SITE_BY_ROLE = { health_care: "clinic", transport: "transport", pharmacy: "pharmacy" };

/**
 * The demo network URLs for this build (local or production, from the generated
 * site-urls.js). A role without a demo site starts unconnected.
 *
 * @returns {Record<string, string>} Network URL by slot.
 */
export function demoServices() {
  const services = {};
  for (const [slot, app] of Object.entries(DEMO_SITE_BY_ROLE)) {
    if (SITE_URLS[app]) {
      services[slot] = SITE_URLS[app].network;
    }
  }
  return services;
}
