// The rules that keep an errand's parts in step, as pure functions.
//
// Code decides here, not the model: whether two parts of the errand clash, and what to move
// when one of them moved. Times are the services' own local times, "YYYY-MM-DDTHH:MM".
// Tested in tests/unit/errand-rules.test.mjs.

/** How early the visitor should be at an appointment, in minutes. */
export const EARLY_MINUTES = 15;

/** A ride belongs to an appointment when it arrives, or leaves, within this many minutes of it. */
const RIDE_NEAR_MINUTES = 180;

/** Before and after an appointment the visitor is on the way, when no ride says otherwise. */
const TRAVEL_MINUTES = 60;

/** Pickup times are on this grid, in minutes. */
const PICKUP_GRID = 15;

/** The pharmacy's delivery windows: id, first hour and last hour. */
const DELIVERY_WINDOWS = [
  { id: "morning", start: "09:00", end: "12:00", label: "9 AM to 12 PM" },
  { id: "midday", start: "12:00", end: "15:00", label: "12 PM to 3 PM" },
  { id: "afternoon", start: "15:00", end: "18:00", label: "3 PM to 6 PM" },
];

/**
 * @typedef {object} Step - A plan step (careroute-page.js) with what its service said.
 * @property {string} id
 * @property {string} title
 * @property {string} startsAt
 * @property {string} [endsAt]
 * @property {string} [kind] - appointment, ride, delivery or pickup.
 * @property {string} status
 */

/**
 * @typedef {object} Repair - One booking to move, and the time that fits.
 * @property {string} stepId
 * @property {string} label - The button's words.
 * @property {string} why
 * @property {Record<string, string>} change - Values for the service's own change page.
 */

/** Minutes since 1970 of a local time. Both sides of every comparison are in one zone. */
const minutes = (local) => Date.parse(`${local}:00Z`) / 60_000;

/** The local time of minutes since 1970. */
const local = (value) => new Date(value * 60_000).toISOString().slice(0, 16);

/** "10:45 AM" of a local time. */
export function clockLabel(value) {
  return new Date(`${value}:00Z`).toLocaleTimeString("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
}

/** "Tuesday, December 29" of a local time. */
export function dayLabel(value) {
  return new Date(`${value}:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
}

/**
 * A moment as local time in a zone.
 *
 * @param {string} iso - An ISO moment.
 * @param {string} timeZone - Such as "America/New_York".
 */
export function localTime(iso, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(iso))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Steps that are really booked and have both times. */
const booked = (plan) => plan.filter((step) => (step.status === "booked" || step.status === "ordered") && step.startsAt && step.endsAt && step.kind);

/** The rides that take the visitor to an appointment time, and home from it. */
function ridesOf(steps, start, end) {
  const rides = steps.filter((step) => step.kind === "ride");
  return {
    there: rides.filter((ride) => minutes(ride.endsAt) <= start + 30 && minutes(ride.endsAt) >= start - RIDE_NEAR_MINUTES && minutes(ride.startsAt) < start),
    back: rides.filter((ride) => minutes(ride.startsAt) > start && minutes(ride.startsAt) <= end + RIDE_NEAR_MINUTES),
  };
}

/** Whether the visitor is out during a delivery because of an appointment. */
function outDuring(delivery, start, end) {
  return minutes(delivery.startsAt) < end + TRAVEL_MINUTES && minutes(delivery.endsAt) > start - TRAVEL_MINUTES;
}

/**
 * The first delivery window when the visitor is home: later that day, earlier that day,
 * then the days after. The pharmacy checks it again and may offer another.
 *
 * @param {number} start - The appointment's start.
 * @param {number} end - The appointment's end.
 */
function freeWindow(start, end) {
  const today = local(start).slice(0, 10);
  for (let offset = 0; offset < 4; offset += 1) {
    const date = local(minutes(`${today}T12:00`) + offset * 1440).slice(0, 10);
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
      continue; // The pharmacy is closed on Sundays.
    }
    const free = DELIVERY_WINDOWS.filter((window) => !outDuring({ startsAt: `${date}T${window.start}`, endsAt: `${date}T${window.end}` }, start, end));
    const later = free.find((window) => minutes(`${date}T${window.start}`) >= end);
    if (later || free[0]) {
      return { date, window: later || free[0] };
    }
  }
  return null;
}

/**
 * What to move after an appointment moved.
 *
 * @param {Step[]} plan - The plan, with the appointment already at its new time.
 * @param {{stepId: string, oldStart: string, oldEnd: string}} moved - The appointment and when it was.
 * @returns {Repair[]}
 */
export function repairsFor(plan, moved) {
  const steps = booked(plan);
  const appointment = steps.find((step) => step.id === moved.stepId && step.kind === "appointment");
  if (!appointment) {
    return [];
  }
  const [oldStart, start, end] = [moved.oldStart, appointment.startsAt, appointment.endsAt].map(minutes);
  const { there, back } = ridesOf(steps, oldStart, minutes(moved.oldEnd));
  const repairs = [];
  for (const ride of there) {
    const arriveBy = local(start - EARLY_MINUTES);
    const early = start - minutes(ride.endsAt);
    if (early < 0 || early > TRAVEL_MINUTES) {
      repairs.push({
        stepId: ride.id,
        label: `Move my ride: arrive by ${clockLabel(arriveBy)}`,
        why: early < 0 ? "The ride would arrive after the appointment starts." : "The ride would arrive much too early.",
        change: { date: arriveBy.slice(0, 10), time: arriveBy.slice(11), timeMeans: "arrive-by" },
      });
    }
  }
  for (const ride of back) {
    // As long after the appointment as before, on the pickup grid.
    const pickup = local(Math.ceil((minutes(ride.startsAt) + start - oldStart) / PICKUP_GRID) * PICKUP_GRID);
    if (start !== oldStart) {
      repairs.push({
        stepId: ride.id,
        label: `Move my ride home: pickup at ${clockLabel(pickup)}`,
        why: "The ride home was planned for the old time.",
        change: { date: pickup.slice(0, 10), time: pickup.slice(11), timeMeans: "pickup" },
      });
    }
  }
  for (const delivery of steps.filter((step) => step.kind === "delivery" && outDuring(step, start, end))) {
    const free = freeWindow(start, end);
    if (free) {
      repairs.push({
        stepId: delivery.id,
        label: `Move my delivery: ${dayLabel(`${free.date}T12:00`)}, ${free.window.label}`,
        why: "You would be out when the delivery comes.",
        change: { date: free.date, deliveryWindow: free.window.id },
      });
    }
  }
  return repairs;
}

/**
 * What does not fit together in an errand, in plain sentences for the visitor and the
 * assistant. Only booked parts count.
 *
 * @param {Step[]} plan
 * @returns {string[]}
 */
export function conflictsIn(plan) {
  const steps = booked(plan);
  const conflicts = [];
  for (const appointment of steps.filter((step) => step.kind === "appointment")) {
    const [start, end] = [minutes(appointment.startsAt), minutes(appointment.endsAt)];
    const at = clockLabel(appointment.startsAt);
    for (const ride of ridesOf(steps, start, end).there) {
      if (minutes(ride.endsAt) > start) {
        conflicts.push(`The ride arrives at ${clockLabel(ride.endsAt)}, after "${appointment.title}" starts at ${at}.`);
      }
    }
    for (const delivery of steps.filter((step) => step.kind === "delivery" && outDuring(step, start, end))) {
      conflicts.push(`The delivery between ${clockLabel(delivery.startsAt)} and ${clockLabel(delivery.endsAt)} may come while the visitor is out for "${appointment.title}" at ${at}.`);
    }
  }
  const visits = steps.filter((step) => step.kind === "appointment").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  visits.slice(1).forEach((visit, index) => {
    if (visits[index].endsAt > visit.startsAt) {
      conflicts.push(`"${visits[index].title}" and "${visit.title}" are at the same time.`);
    }
  });
  return conflicts;
}
