// Registers the CareRoute panel's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a CarePage method, so the assistant and the panel share one set of
// rules. Bookings are not here: each connected service books in its own window.

import { App, NEEDS, STEP_STATUSES } from "./js/careroute-page.js";
import { ROLE_SLOTS } from "./js/directory.js";

/**
 * CareRoute's actions, as the runtime registers them.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getCarePlanAction());
    actions.register(SiteActions.updateProfileAction());
    actions.register(SiteActions.saveStepAction());
    actions.register(SiteActions.removeStepAction());
    actions.register(SiteActions.offerMoveAction());
  }

  /** Read today's date, the profile, the connected services and the plan. */
  static getCarePlanAction() {
    return {
      name: "get_care_plan",
      description:
        "Read today's date and time zone, the visitor's care profile (zone, needs, language), every role with the service connected to it (name, link, what it says it does) or connected false, and the errand plan with each step's stepId. Changes nothing. The instructions already hold it as each message starts.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  /** Save coarse facts about the visitor. */
  static updateProfileAction() {
    return {
      name: "update_care_profile",
      description:
        "Save the visitor's zone or neighborhood, needs and preferred language in this browser, when the visitor tells you them. Never a name, street address, phone number or email. Shown in the panel. Returns the saved profile, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          zone: {
            type: "string",
            maxLength: 60,
            description: "Neighborhood or zone only, such as Lakeshore.",
          },
          needs: {
            type: "array",
            maxItems: NEEDS.length,
            items: { type: "string", enum: NEEDS.map((need) => need.id) },
            description: "Every need that applies, replacing the saved list.",
          },
          language: {
            type: "string",
            maxLength: 40,
            description: "Preferred language, such as Spanish.",
          },
        },
      },
      execute: (args) => App.page.updateProfile(args),
    };
  }

  /** Add or update one errand step. */
  static saveStepAction() {
    return {
      name: "save_plan_step",
      description:
        "Add a step to the errand plan shown in the panel, or update one with its stepId, after a service confirms a booking or order (or to note a planned step). No names, phone numbers or street addresses. Returns the stepId.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["role", "title", "status"],
        properties: {
          stepId: {
            type: "string",
            minLength: 36,
            maxLength: 36,
            description: "Only to update a step: its stepId from website_get_care_plan.",
          },
          role: { type: "string", enum: ROLE_SLOTS, description: "The service tool that handled it." },
          title: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Short title, such as \"Cardiology with Dr. Sato\" or \"Wheelchair van to the clinic\".",
          },
          startsAt: {
            type: "string",
            minLength: 16,
            maxLength: 16,
            description: "Local start time YYYY-MM-DDTHH:MM (appointment start, ride pickup, order ready or delivery window start).",
          },
          place: {
            type: "string",
            maxLength: 120,
            description: "Public place, such as the clinic's name and floor, or \"Pickup at Riverbend Pharmacy\".",
          },
          code: { type: "string", maxLength: 24, description: "The code the service gave, if any." },
          status: { type: "string", enum: STEP_STATUSES, description: "planned, booked, ordered or cancelled." },
          note: { type: "string", maxLength: 200, description: "Short note, such as the fare or what to bring." },
        },
      },
      execute: (args) => App.page.saveStep(args),
    };
  }

  /** Offer to move a booked ride or delivery. */
  static offerMoveAction() {
    return {
      name: "offer_move",
      description:
        "When the visitor wants a booked ride or delivery at another time, show a button that opens the service's page to move it. Never book a second one instead. Moves nothing by itself. Returns ok, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stepId", "date", "time"],
        properties: {
          stepId: { type: "string", minLength: 36, maxLength: 36, description: "The stepId from website_get_care_plan." },
          date: { type: "string", format: "date", description: "The new day, YYYY-MM-DD." },
          time: { type: "string", minLength: 5, maxLength: 5, description: "HH:MM, 24-hour. Ride: when to arrive. Delivery: any time in the wanted window." },
        },
      },
      execute: (args) => App.page.offerMove?.(args) ?? { ok: false, reason: "The page is still loading. Try again." },
    };
  }

  /** Remove a step from the plan. */
  static removeStepAction() {
    return {
      name: "unlist_plan_step",
      description:
        "Remove one step from CareRoute's plan when the visitor asks. It does not cancel anything at the service. Returns ok, or ok false when the stepId is unknown.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stepId"],
        properties: {
          stepId: { type: "string", minLength: 36, maxLength: 36, description: "The stepId from website_get_care_plan." },
        },
      },
      execute: (args) => App.page.removeStep(args.stepId),
    };
  }
}

/**
 * The runtime calls this to register the page's actions.
 *
 * @param {object} actions - The runtime's registry.
 */
export function registerActions(actions) {
  SiteActions.registerActions(actions);
}
