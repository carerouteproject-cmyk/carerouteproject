// Registers the clinic page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a ClinicPage method, so the assistant and the page's own form share
// one set of rules (which run on the clinic's server). Nothing here decides anything.

import { App } from "./js/clinic-page.js";

/**
 * The clinic's actions, as the runtime registers them.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getClinicInfoAction());
    actions.register(SiteActions.findTimesAction());
    actions.register(SiteActions.showTimesAction());
    actions.register(SiteActions.bookAppointmentAction());
  }

  /** The search arguments every search action takes. */
  static searchSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["fromDate", "toDate"],
      properties: {
        specialtyId: {
          type: "string",
          enum: App.page.specialtyIds(),
          description: "Specialty id from website_get_clinic_info. Give this or doctorId.",
        },
        doctorId: {
          type: "string",
          enum: App.page.doctorIds(),
          description: "Doctor id from website_get_clinic_info, when the visitor wants one doctor.",
        },
        fromDate: {
          type: "string",
          format: "date",
          description: "First day to search, YYYY-MM-DD, from today's date in website_get_clinic_info.",
        },
        toDate: {
          type: "string",
          format: "date",
          description: "Last day to search, YYYY-MM-DD. At most 14 days after fromDate.",
        },
        stepFreeOnly: {
          type: "boolean",
          description: "True to keep only rooms reachable without steps, such as for a wheelchair user.",
        },
      },
    };
  }

  /** Read the clinic's facts, catalog, today's date and what the page shows. */
  static getClinicInfoAction() {
    return {
      name: "get_clinic_info",
      description:
        "Read the clinic's address, opening hours, accessibility, specialties, doctors (languages, step-free rooms), the access support it arranges, today's date, the results shown on the page and the visitor's own last booking. Changes nothing. Call it first in each turn that needs any of these: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** Find free times without changing the page. */
  static findTimesAction() {
    return {
      name: "find_appointment_times",
      description:
        "Find free appointment times for a specialty or a doctor between two dates. Returns each time's slotId, doctor, start time, floor and whether the room is step-free, or ok false with a reason. Changes nothing on the page. Use website_get_clinic_info first for ids and today's date.",
      effect: "read",
      inputSchema: SiteActions.searchSchema(),
      execute: (args) => App.page.findTimes(args),
    };
  }

  /** Show free times in the page's results panel. */
  static showTimesAction() {
    return {
      name: "show_appointment_times",
      description:
        "Call it only when the visitor asks to see the times on the page. Runs the same search as website_find_appointment_times and puts the results in the page's results panel, replacing what was there. Returns the results and the new version.",
      effect: "write",
      inputSchema: SiteActions.searchSchema(),
      execute: (args) => App.page.showTimes(args),
    };
  }

  /** Book one appointment, after the visitor confirms. */
  static bookAppointmentAction() {
    return {
      name: "book_appointment",
      description:
        "Book the appointment at one slotId from website_find_appointment_times or the page's results. First ask the visitor for the patient's full name and a phone number, and which access support they need, if any. The browser asks the visitor to confirm. Returns the appointment code, time, doctor and arrival advice, or ok false with the clinic's reason, such as the time being taken.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["slotId", "fullName", "phone"],
        properties: {
          slotId: {
            type: "string",
            minLength: 36,
            maxLength: 36,
            description: "The slotId of a free time from a search result in this turn or the page.",
          },
          fullName: {
            type: "string",
            minLength: 1,
            maxLength: 100,
            description: "The patient's full name, as the visitor gave it.",
          },
          phone: {
            type: "string",
            minLength: 1,
            maxLength: 30,
            description: "A phone number for the clinic to reach the patient, as the visitor gave it.",
          },
          accessNeeds: {
            type: "array",
            maxItems: 4,
            items: { type: "string", enum: App.page.accessNeedIds() },
            description: "Access support ids from website_get_clinic_info that the visitor asked for. Empty when none.",
          },
          note: {
            type: "string",
            maxLength: 300,
            description: "Optional short reason for the visit, in the visitor's words.",
          },
        },
      },
      execute: (args) => App.page.book(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
