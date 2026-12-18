// The actions this clinic shares with other agent sites, through its action bridge.
// When another site's assistant calls this clinic, the bridge loads this module in a
// hidden frame on the clinic's origin. That frame has no page, so these actions read the
// clinic's API directly — live availability, never anyone's personal data.
//
// Only the names in agent-manifest.json "actions.agentTools" reach a partner's agents.

import { ClinicApi } from "../js/clinic-api.js";
import { EVERY_SITE } from "../js/partners.js";
import { BookingWindow } from "./booking-window.js";

/**
 * Shares the clinic's public reads, and its booking write, with partner sites.
 */
class BridgeActions {
  /**
   * Register the shared reads and the booking window.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static async registerActions(actions) {
    // The bridge frame has no page object, so the enums come from the catalog itself.
    const catalog = await ClinicApi.catalog();
    actions.register(BridgeActions.getClinicInfoAction(catalog));
    actions.register(BridgeActions.findTimesAction(catalog));
    actions.register(BookingWindow.definition());
  }

  /**
   * Shared read of the clinic's public facts and catalog. Same name as the page's action
   * so the network's instructions fit both; it leaves out what belongs to one visitor.
   *
   * @param {object} catalog - The clinic catalog.
   */
  static getClinicInfoAction(catalog) {
    return {
      name: "get_clinic_info",
      description:
        "Read the clinic's address, opening hours, accessibility, specialties, doctors (languages, step-free rooms), the access support it arranges and today's date. Changes nothing. Call it before answering about the clinic.",
      effect: "read",
      availability: "bridge",
      // Only what the public page shows, so every site may read it.
      callerOrigins: EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.readInfo(catalog),
    };
  }

  /**
   * The public part of the page state.
   *
   * @param {object} catalog - The clinic catalog.
   */
  static readInfo(catalog) {
    const now = new Date();
    const zone = "America/New_York";
    return {
      today: {
        date: new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(now),
        label: new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(now),
      },
      clinic: catalog.facts,
      clinicPage: new URL("../", import.meta.url).href,
      specialties: catalog.specialties,
      doctors: catalog.doctors,
      accessSupport: BookingWindow.ACCESS_NEEDS,
    };
  }

  /**
   * Shared read of free times: the same search the page's action runs.
   *
   * @param {object} catalog - The clinic catalog.
   */
  static findTimesAction(catalog) {
    return {
      name: "find_appointment_times",
      description:
        "Find free appointment times for a specialty or a doctor between two dates. Returns each time's slotId, doctor, start time, floor and whether the room is step-free, or ok false with a reason. Changes nothing. Use get_clinic_info first for ids and today's date.",
      effect: "read",
      availability: "bridge",
      // Free times are public on the clinic's page.
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["fromDate", "toDate"],
        properties: {
          specialtyId: {
            type: "string",
            enum: catalog.specialties.map((item) => item.id),
            description: "Specialty id from get_clinic_info. Give this or doctorId.",
          },
          doctorId: {
            type: "string",
            enum: catalog.doctors.map((item) => item.id),
            description: "Doctor id from get_clinic_info, for one doctor.",
          },
          fromDate: { type: "string", format: "date", description: "First day, YYYY-MM-DD." },
          toDate: { type: "string", format: "date", description: "Last day, YYYY-MM-DD, at most 14 days after fromDate." },
          stepFreeOnly: { type: "boolean", description: "True to keep only step-free rooms." },
        },
      },
      execute: (args) => ClinicApi.searchSlots(args),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
