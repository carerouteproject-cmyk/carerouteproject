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
export const TRAVEL_MINUTES = 60;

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
 * @property {number} [over] - When it ends, in milliseconds.
 * @property {{id: string, way: string, gap: number}} [visit] - Rides: the appointment it serves (linkRides).
 */

/**
 * @typedef {object} Repair - One booking to move, and the time that fits.
 * @property {string} stepId
 * @property {string} label - The button's words.
 * @property {string} why
 * @property {string} name - What moves: "Ride", "Ride home" or "Delivery".
 * @property {string} before - Its time now, in words.
 * @property {string} after - The time that fits, in words.
 * @property {string} next - The new start or arrival, as a local time.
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

/** A time in words, with its day when that is not the day of `other`. */
export function timeWords(value, other) {
  return value.slice(0, 10) === other.slice(0, 10) ? clockLabel(value) : `${dayLabel(value)}, ${clockLabel(value)}`;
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

/**
 * Which appointment a ride serves, by time alone: the visit it arrives just before, or
 * leaves just after, whichever is closer.
 *
 * @param {Step} ride
 * @param {Step[]} visits
 * @returns {{id: string, way: "there" | "back", gap: number} | null} `gap` is how early the
 *   ride arrives, or how long after the visit starts it leaves, in minutes.
 */
function visitOf(ride, visits) {
  const [from, to] = [minutes(ride.startsAt), minutes(ride.endsAt)];
  let best = null;
  for (const visit of visits) {
    const [start, end] = [minutes(visit.startsAt), minutes(visit.endsAt)];
    if (from < start && to <= start + 30 && to >= start - RIDE_NEAR_MINUTES) {
      const far = Math.abs(start - to);
      if (!best || far < best.far) best = { far, link: { id: visit.id, way: "there", gap: start - to } };
    }
    if (from > start && from <= end + RIDE_NEAR_MINUTES) {
      const far = Math.abs(from - end);
      if (!best || far < best.far) best = { far, link: { id: visit.id, way: "back", gap: from - start } };
    }
  }
  return best?.link ?? null;
}

/**
 * Tie every booked ride to the appointment it serves, before an appointment moves. The tie
 * is kept on the ride, so CareRoute still knows it after any number of moves and reloads.
 * A ride that got a new time of its own is tied again, because the visitor chose that time.
 *
 * @param {Step[]} plan
 * @param {string} [changedId] - A ride whose own time just changed.
 * @returns {Step[]} The same plan, with `visit` on its rides.
 */
export function linkRides(plan, changedId = "") {
  const steps = booked(plan);
  const visits = steps.filter((step) => step.kind === "appointment");
  return plan.map((step) => {
    if (step.kind !== "ride" || !steps.includes(step)) {
      return step;
    }
    const kept = step.visit && visits.some((visit) => visit.id === step.visit.id);
    if (kept && step.id !== changedId) {
      return step;
    }
    // A new time that suits the same visit keeps it; one that does not leaves the clash visible.
    const same = kept ? visits.filter((visit) => visit.id === step.visit.id) : visits;
    const visit = visitOf(step, same) ?? (kept ? step.visit : null);
    return visit ? { ...step, visit } : step;
  });
}

/** Whether the visitor is out during a delivery because of an appointment. */
function outDuring(delivery, start, end) {
  return minutes(delivery.startsAt) < end + TRAVEL_MINUTES && minutes(delivery.endsAt) > start - TRAVEL_MINUTES;
}

/** The service's local time now, in minutes: its own answer holds the same moment in both forms. */
const nowAt = (step, now) => (step.over ? minutes(step.endsAt) + (now - step.over) / 60_000 : Number.NEGATIVE_INFINITY);

/**
 * The first delivery window that has not started and finds the visitor at home: later on
 * the day of the visit, earlier that day, then the days after. The pharmacy checks it again.
 *
 * @param {Step} visit - The appointment in the way.
 * @param {Step[]} visits - Every appointment.
 * @param {number} now - The service's local time, in minutes.
 */
function freeWindow(visit, visits, now) {
  const today = visit.startsAt.slice(0, 10);
  for (let offset = 0; offset < 5; offset += 1) {
    const date = local(minutes(`${today}T12:00`) + offset * 1440).slice(0, 10);
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
      continue; // The pharmacy is closed on Sundays.
    }
    const free = DELIVERY_WINDOWS.filter(
      (window) =>
        minutes(`${date}T${window.start}`) > now &&
        !visits.some((other) => outDuring({ startsAt: `${date}T${window.start}`, endsAt: `${date}T${window.end}` }, minutes(other.startsAt), minutes(other.endsAt))),
    );
    const later = free.find((window) => minutes(`${date}T${window.start}`) >= minutes(visit.endsAt));
    if (later || free[0]) {
      return { date, window: later || free[0] };
    }
  }
  return null;
}

/**
 * Everything booked that does not fit an appointment, with the time that would. It is
 * worked out from the plan alone, so it is the same after a reload, a second move, or a
 * month: the plan card, the chat's offer and the assistant all read it.
 *
 * @param {Step[]} plan
 * @param {number} [now] - Milliseconds, for tests.
 * @returns {Array<Repair & {conflict: string}>}
 */
export function repairsFor(plan, now = Date.now()) {
  const steps = booked(linkRides(plan));
  const visits = steps.filter((step) => step.kind === "appointment");
  const repairs = [];
  for (const ride of steps.filter((step) => step.kind === "ride" && step.visit)) {
    const visit = visits.find((item) => item.id === ride.visit.id);
    if (!visit) {
      continue;
    }
    const start = minutes(visit.startsAt);
    const at = `"${visit.title}" at ${clockLabel(visit.startsAt)}`;
    if (ride.visit.way === "there") {
      const early = start - minutes(ride.endsAt);
      if (early >= 0 && (early <= TRAVEL_MINUTES || early === ride.visit.gap)) {
        continue;
      }
      const arriveBy = local(start - EARLY_MINUTES);
      const otherDay = ride.startsAt.slice(0, 10) !== visit.startsAt.slice(0, 10);
      repairs.push({
        stepId: ride.id,
        label: `Move my ride: arrive by ${clockLabel(arriveBy)}`,
        why: otherDay ? "The ride is on another day." : early < 0 ? "The ride would arrive after the appointment starts." : "The ride would arrive much too early.",
        conflict: otherDay
          ? `The ride is on ${dayLabel(ride.startsAt)}, but ${at} is on ${dayLabel(visit.startsAt)}.`
          : `The ride arrives at ${clockLabel(ride.endsAt)}, ${early < 0 ? "after" : "much too early for"} ${at}.`,
        name: "Ride",
        before: `arrives ${timeWords(ride.endsAt, visit.startsAt)}`,
        after: `arrives ${clockLabel(arriveBy)}`,
        next: arriveBy,
        change: { date: arriveBy.slice(0, 10), time: arriveBy.slice(11), timeMeans: "arrive-by" },
      });
      continue;
    }
    // As long after the visit starts as when it was booked, on the pickup grid.
    const gap = minutes(ride.startsAt) - start;
    if (Math.abs(gap - ride.visit.gap) < PICKUP_GRID) {
      continue;
    }
    const pickup = local(Math.ceil((start + ride.visit.gap) / PICKUP_GRID) * PICKUP_GRID);
    repairs.push({
      stepId: ride.id,
      label: `Move my ride home: pickup at ${clockLabel(pickup)}`,
      why: "The ride home was planned for the old time.",
      conflict: `The ride home on ${dayLabel(ride.startsAt)} at ${clockLabel(ride.startsAt)} was planned for another time of ${at}.`,
      name: "Ride home",
      before: timeWords(ride.startsAt, visit.startsAt),
      after: clockLabel(pickup),
      next: pickup,
      change: { date: pickup.slice(0, 10), time: pickup.slice(11), timeMeans: "pickup" },
    });
  }
  for (const delivery of steps.filter((step) => step.kind === "delivery")) {
    const visit = visits.find((item) => outDuring(delivery, minutes(item.startsAt), minutes(item.endsAt)));
    const free = visit && freeWindow(visit, visits, nowAt(delivery, now));
    if (free) {
      repairs.push({
        stepId: delivery.id,
        label: `Move my delivery: ${dayLabel(`${free.date}T12:00`)}, ${free.window.label}`,
        why: "You would be out when the delivery comes.",
        conflict: `The delivery between ${clockLabel(delivery.startsAt)} and ${clockLabel(delivery.endsAt)} may come while you are out for "${visit.title}" at ${clockLabel(visit.startsAt)}.`,
        name: "Delivery",
        before: `${clockLabel(delivery.startsAt)} to ${clockLabel(delivery.endsAt)}`,
        after: free.date === delivery.startsAt.slice(0, 10) ? free.window.label : `${dayLabel(`${free.date}T12:00`)}, ${free.window.label}`,
        next: `${free.date}T${free.window.start}`,
        change: { date: free.date, deliveryWindow: free.window.id },
      });
    }
  }
  return repairs;
}

/**
 * What does not fit together in an errand, in plain sentences for the visitor and the
 * assistant. Only booked parts count. Everything that can be moved is one of repairsFor.
 *
 * @param {Step[]} plan
 * @param {number} [now] - Milliseconds, for tests.
 * @returns {string[]}
 */
export function conflictsIn(plan, now = Date.now()) {
  const conflicts = repairsFor(plan, now).map(({ conflict }) => conflict);
  const visits = booked(plan).filter((step) => step.kind === "appointment").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  visits.slice(1).forEach((visit, index) => {
    if (visits[index].endsAt > visit.startsAt) {
      conflicts.push(`"${visits[index].title}" and "${visit.title}" are at the same time.`);
    }
  });
  return conflicts;
}
