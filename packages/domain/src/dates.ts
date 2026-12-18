/**
 * Date helpers.
 *
 * The AI model has no clock, so every state a site returns includes today's date, and
 * every date is given twice: in the form actions take ("2027-01-05") and readable with
 * its weekday ("Tue, Jan 5, 2027"). All services in the demo city run on one time zone.
 */

/** The demo city's time zone. Every slot, ride and pickup is in this zone. */
export const SERVICE_TIME_ZONE = "America/New_York";

/** A date in both forms the model needs. */
export interface DayInfo {
  /** ISO calendar date, the form actions take, such as "2027-01-05". */
  date: string;
  /** Readable form with the weekday, such as "Tue, Jan 5, 2027". */
  label: string;
}

/** A moment in both forms the model needs. */
export interface MomentInfo {
  /** ISO 8601 timestamp with offset, the form actions take. */
  iso: string;
  /** Readable local form, such as "Tue, Jan 5, 2027, 10:30 AM". */
  label: string;
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: SERVICE_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const MOMENT_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: SERVICE_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const ISO_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: SERVICE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Matches a plain calendar date such as "2027-01-05". */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The calendar date of a moment in the service time zone.
 *
 * @param moment - Any instant.
 * @returns The ISO date, such as "2027-01-05".
 */
export function serviceDate(moment: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return ISO_DATE_FORMAT.format(moment);
}

/**
 * Today's date in the service time zone, in both forms.
 *
 * Call it each time a state is read, never once at load: a page may stay open past
 * midnight.
 *
 * @param now - The current instant; injectable for tests.
 */
export function today(now: Date = new Date()): DayInfo {
  return { date: serviceDate(now), label: DAY_FORMAT.format(now) };
}

/**
 * Describe an ISO calendar date in both forms.
 *
 * Noon UTC is used so the weekday never shifts across time zones.
 *
 * @param isoDate - A date such as "2027-01-05".
 */
export function describeDay(isoDate: string): DayInfo {
  const noon = new Date(`${isoDate}T12:00:00Z`);
  return { date: isoDate, label: DAY_FORMAT.format(noon) };
}

/**
 * Describe an instant in both forms.
 *
 * @param moment - The instant to describe.
 */
export function describeMoment(moment: Date): MomentInfo {
  return { iso: moment.toISOString(), label: MOMENT_FORMAT.format(moment) };
}

/**
 * Add whole days to an ISO calendar date.
 *
 * @param isoDate - A date such as "2027-01-05".
 * @param days - Days to add; may be negative.
 */
export function addDays(isoDate: string, days: number): string {
  const moment = new Date(`${isoDate}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
}

/**
 * The instant of a wall-clock time in the service time zone.
 *
 * Works out the zone's UTC offset on that date (it changes with daylight saving time).
 *
 * @param isoDate - A date such as "2027-01-05".
 * @param time - A 24-hour time such as "09:30".
 */
export function serviceTime(isoDate: string, time: string): Date {
  // Read the wall clock as if it were UTC, then shift by the zone's offset at that moment.
  const asUtc = new Date(`${isoDate}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SERVICE_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(asUtc);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const zoneWallClock = new Date(`${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:00Z`);
  const offsetMs = zoneWallClock.getTime() - asUtc.getTime();
  return new Date(asUtc.getTime() - offsetMs);
}

/**
 * Check that a string is a real calendar date in ISO form.
 *
 * @param value - The candidate, such as "2027-02-30" (refused).
 */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const moment = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 10) === value;
}

const CLOCK_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: SERVICE_TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

/** Matches a 24-hour wall-clock time such as "09:30". */
export const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * The wall-clock time of an instant in the service time zone.
 *
 * @param moment - Any instant.
 * @returns A 24-hour time such as "09:30".
 */
export function serviceClock(moment: Date): string {
  return CLOCK_FORMAT.format(moment);
}

/**
 * Minutes since midnight of a 24-hour time.
 *
 * @param time - A time such as "09:30".
 */
export function clockMinutes(time: string): number {
  const [hours = "0", minutes = "0"] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
}
