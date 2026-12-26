// The questions CareRoute answers for any other agent site, through its action bridge.
//
// Both are public reads: what CareRoute does, and whether the times of an errand fit. They
// run in a hidden frame with no page, use no AI model, and never look at this browser's
// plan, profile or connected services, so they hold nothing about any visitor.

import { conflictsIn, repairsFor, TRAVEL_MINUTES } from "../js/errand-rules.js";

/** Any site may ask: the answers are on the public page, or worked out from the question. */
const EVERY_SITE = ["*"];

/** A local time, as errand-rules.js reads it. */
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/** How long a visit lasts when the question does not say, in minutes. */
const VISIT_MINUTES = 30;

/** One local time of the question. */
const timeProperty = (description) => ({ type: "string", minLength: 16, maxLength: 16, description: `${description} Local time, YYYY-MM-DDTHH:MM.` });

/** Shares CareRoute's public reads. */
class BridgeActions {
  /**
   * Register the shared reads.
   *
   * @param {{register: (definition: object) => void}} actions - The runtime's registry.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.infoAction());
    actions.register(BridgeActions.timesFitAction());
  }

  /** What CareRoute is and how a business joins it: what the public page says. */
  static infoAction() {
    return {
      name: "get_careroute_info",
      description:
        "Read what CareRoute does, the kinds of services it coordinates, its accessibility and how a business joins it. Use it to answer another site's assistant. Changes nothing and holds nothing about any visitor.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.info(),
    };
  }

  /** The public facts. */
  static info() {
    const page = new URL("../", import.meta.url).href;
    return {
      name: "CareRoute",
      page,
      does: "Arranges one errand across independent websites, such as a doctor's appointment, an accessible ride and a pharmacy delivery, by voice or chat. When one booking moves, it offers to move the rest.",
      for: "Older people and people with low vision or reduced mobility, and their families.",
      servicesItCoordinates: ["health care", "transport", "pharmacy", "medication safety", "care support", "benefits", "documents", "any other agentic website the visitor connects"],
      accessibility: ["voice mode", "keyboard only", "large text", "dark mode"],
      cost: "Free, with no account.",
      note: "Bookings are made by the visitor in each service's own window. CareRoute cannot book for another site.",
      howABusinessJoins: `${page}#businesses`,
    };
  }

  /** Whether the times of an errand fit, by the same rules that repair a visitor's errand. */
  static timesFitAction() {
    return {
      name: "check_times_fit",
      description:
        "Check whether an appointment, the ride to it and a home delivery fit together: when the ride should arrive, and between which times nobody is home for the delivery. Works only on the times given, by fixed rules. Changes nothing. Never send names or addresses.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["visitStart"],
        properties: {
          visitStart: timeProperty("When the appointment starts."),
          visitEnd: timeProperty("When it ends. Half an hour after it starts when left out."),
          rideArrives: timeProperty("When the ride to the appointment arrives."),
          deliveryStart: timeProperty("When the delivery window opens. Give deliveryEnd too."),
          deliveryEnd: timeProperty("When the delivery window closes."),
        },
      },
      execute: (args) => BridgeActions.timesFit(args),
    };
  }

  /**
   * @param {{visitStart: string, visitEnd?: string, rideArrives?: string, deliveryStart?: string, deliveryEnd?: string}} args
   */
  static timesFit({ visitStart, visitEnd, rideArrives, deliveryStart, deliveryEnd }) {
    const given = Object.entries({ visitStart, visitEnd, rideArrives, deliveryStart, deliveryEnd }).filter(([, value]) => value);
    const wrong = given.find(([, value]) => !LOCAL_TIME.test(value) || Number.isNaN(Date.parse(`${value}:00Z`)));
    if (wrong) {
      return { ok: false, field: wrong[0], reason: "Give each time as YYYY-MM-DDTHH:MM, such as 2027-01-05T10:30." };
    }
    if (Boolean(deliveryStart) !== Boolean(deliveryEnd)) {
      return { ok: false, field: "deliveryEnd", reason: "Give both the start and the end of the delivery window." };
    }
    const end = visitEnd || new Date(Date.parse(`${visitStart}:00Z`) + VISIT_MINUTES * 60_000).toISOString().slice(0, 16);
    if (end <= visitStart || (deliveryStart && deliveryEnd <= deliveryStart)) {
      return { ok: false, field: end <= visitStart ? "visitEnd" : "deliveryEnd", reason: "Each part must end after it starts." };
    }
    const part = (id, title, kind, startsAt, endsAt, more = {}) => ({ id, title, kind, startsAt, endsAt, status: "booked", code: "given", ...more });
    const plan = [
      part("visit", "The appointment", "appointment", visitStart, end),
      ...(rideArrives ? [part("ride", "The ride", "ride", rideArrives, rideArrives, { visit: { id: "visit", way: "there", gap: 15 } })] : []),
      ...(deliveryStart ? [part("delivery", "The delivery", "delivery", deliveryStart, deliveryEnd)] : []),
    ];
    const conflicts = conflictsIn(plan);
    const ride = repairsFor(plan).find(({ stepId }) => stepId === "ride");
    const shift = (time, minutes) => new Date(Date.parse(`${time}:00Z`) + minutes * 60_000).toISOString().slice(0, 16);
    return {
      ok: true,
      fits: conflicts.length === 0,
      conflicts,
      ...(ride ? { rideShouldArriveBy: ride.next } : {}),
      // Each pharmacy has its own delivery windows, so this says when the visitor is out, not which to take.
      ...(deliveryStart ? { notHomeFrom: shift(visitStart, -TRAVEL_MINUTES), notHomeUntil: shift(end, TRAVEL_MINUTES) } : {}),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
export const { timesFit, info } = BridgeActions;
