// Every confirmed booking reaches the errand plan, whatever the model does next.
//
// The assistant is told to save a plan step after a service returns a code. In a real test
// it ordered from the pharmacy, said "Your plan now has three steps", and never saved the
// third: the visitor's plan, the family page and the calendar would have missed it.
//
// So the page saves the step itself, from the result the service's own window returned.
// When the assistant saves it too, with a better title, the code makes it the same step.

/** The actions that finish a booking in a service's window: request_appointment, request_ride… */
const BOOKING_ACTION = /^(request|book|order|reserve|schedule)_/;

/** The fields services use for when it starts, the earliest moment first. */
const WHEN_FIELDS = ["pickupAt", "startsAt", "when", "date"];

/** A readable date and its first time: "Mon, Dec 28, 2026, 9:00 AM to 12:00 PM". */
const READABLE = /([A-Z][a-z]+ \d{1,2}, \d{4})(?:\D{1,20}?(\d{1,2}:\d{2} [AP]M))?/;

/**
 * The service's local start time as the plan writes it. The readable label is read first:
 * it is in the service's own time zone, and an ISO moment is not.
 *
 * @param {object} result - What the service's window returned.
 * @returns {string} "YYYY-MM-DDTHH:MM", or "" when the result gives no date and time.
 */
export function startOf(result) {
  const pad = (value) => String(value).padStart(2, "0");
  for (const field of WHEN_FIELDS) {
    const value = result[field];
    const [, day, time] = String(value?.label ?? value ?? "").match(READABLE) || [];
    const date = new Date(day && time ? `${day} ${time}` : "");
    if (!Number.isNaN(date.getTime())) {
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }
  }
  return "";
}

/**
 * A plan step for a confirmed booking.
 *
 * @param {string} role - The role of the service that confirmed it.
 * @param {string} place - The service's name.
 * @param {object} result - What the service's window returned.
 * @returns {object} The input of CarePage.saveStep.
 */
export function stepFor(role, place, result) {
  const items = Array.isArray(result.items) ? result.items.filter((item) => typeof item === "string") : [];
  const title = result.doctor ? `Appointment with ${result.doctor}` : result.vehicle || items.join(", ") || `Booking at ${place}`;
  const price = result.fare ?? result.total;
  return {
    role,
    title: String(title).slice(0, 80),
    startsAt: startOf(result),
    place,
    code: String(result.code),
    status: items.length ? "ordered" : "booked",
    note: typeof price === "string" ? price : "",
  };
}

/** What a booking that must not start tells the assistant when nobody asked for it. */
const NOBODY_ASKED = "Nothing was booked, because the visitor did not ask for this. You may offer it, and book it only if they say yes.";

/** Two bookings this close in time, in minutes, are the same one asked for twice. */
const SAME_MINUTES = 90;

/**
 * Whether a booking request asks for what the plan already holds: the same product, or the
 * same hours. A request that does not say either counts as the same.
 *
 * @param {{title: string, startsAt: string}} step - A booked step of the same role.
 * @param {object} args - The booking action's arguments.
 * @returns {boolean}
 */
export function isSameBooking(step, args) {
  if (Array.isArray(args?.items)) {
    const title = step.title.toLowerCase();
    const words = args.items.flatMap((item) => String(item?.productId ?? "").toLowerCase().split(/[^a-z]+/)).filter((word) => word.length > 3);
    return !words.length || words.some((word) => title.includes(word));
  }
  if (args?.date && args?.time && step.startsAt) {
    return Math.abs(Date.parse(`${args.date}T${args.time}:00Z`) - Date.parse(`${step.startsAt}:00Z`)) <= SAME_MINUTES * 60_000;
  }
  return true;
}

/** Saves what the connected services confirm, and stops the same thing being booked twice. */
export class BookingKeeper {
  /**
   * @param {{execute: Function}} actions - The engine's action registry, which runs every action.
   * @param {object} page - The CareRoute page object.
   * @param {(code: string) => void} onCode - Told each code a service returned, before it is saved.
   * @param {() => number} said - How many messages the visitor has sent.
   */
  constructor(actions, page, onCode, said) {
    this.actions = actions;
    this.page = page;
    this.onCode = onCode;
    this.said = said;
    /** When a second booking was refused, by role: the visitor's message count then. @type {Map<string, number>} */
    this.refused = new Map();
  }

  /** Read the receipts of every action from now on. */
  watch() {
    const execute = this.actions.execute.bind(this.actions);
    this.actions.execute = async (plan, ...rest) => {
      const refusal = plan.length === 1 ? this.mustNotStart(plan[0]) : null;
      if (refusal) {
        return [{ action: plan[0].entry.ref, status: "succeeded", result: { ok: false, reason: refusal } }];
      }
      const receipts = await execute(plan, ...rest);
      (receipts || []).forEach((receipt, index) => this.keep(plan[index]?.entry, receipt));
      return receipts;
    };
  }

  /** The connected role an action belongs to, or undefined for the page's own actions. */
  roleOf(entry) {
    return this.page.connections.list().find(({ connection }) => connection?.networkUrl === `${entry.base.replace(/\/$/, "")}/${entry.network}`);
  }

  /**
   * Why a booking must not start: the plan has it already, or nobody asked for it. In tests
   * the assistant ordered the same product again while it was fixing the ride, and booked a
   * van for someone who said "my daughter drives me". Once the visitor speaks after the
   * refusal, it is their decision.
   *
   * @param {{entry: object, args: object}} call
   * @returns {string} The reason, or "" when it may go on.
   */
  mustNotStart({ entry, args }) {
    const slot = BOOKING_ACTION.test(entry.name) ? this.roleOf(entry)?.slot : "";
    if (!slot || this.page.missing().includes(slot) || (this.refused.has(slot) && this.said() > this.refused.get(slot))) {
      return "";
    }
    if (this.page.isNotAskedFor(slot)) {
      this.refused.set(slot, this.said());
      return NOBODY_ASKED;
    }
    const step = this.page.plan.find((item) => item.role === slot && item.code && (item.status === "booked" || item.status === "ordered") && isSameBooking(item, args));
    if (!step) {
      return "";
    }
    this.refused.set(slot, this.said());
    return `Nothing new was booked, because the visitor already has this: ${step.title}, code ${step.code}. Only if the visitor wants a second one, ask them first.`;
  }

  /**
   * Save the step one receipt confirms, if it does.
   *
   * @param {{name: string, base: string, network: string}} entry - The action that ran.
   * @param {{status: string, result?: object}} receipt
   */
  keep(entry, receipt) {
    const result = receipt?.result;
    if (!entry || receipt.status !== "succeeded" || !result?.ok || typeof result.code !== "string" || !result.code || !BOOKING_ACTION.test(entry.name)) {
      return;
    }
    const role = this.roleOf(entry);
    if (role) {
      this.onCode(result.code);
      this.page.saveStep({ ...stepFor(role.slot, role.connection.label, result), site: role.connection.siteUrl });
    }
  }
}
