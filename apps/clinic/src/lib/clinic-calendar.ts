/** Dates and times as the clinic's page shows them, in the clinic's time zone. */
import type { PublicSlot } from "@/server/clinic-types";

const TIME_ZONE = "America/New_York";

/** How many days one search covers: the most the clinic's server allows. */
export const SEARCH_DAYS = 14;

/** The clinic's date of an instant, as YYYY-MM-DD. */
function isoDay(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(moment);
}

/** Today's date at the clinic, as YYYY-MM-DD. */
function clinicToday(): string {
  return isoDay(new Date());
}

/** Add whole days to a YYYY-MM-DD date. */
export function addDays(isoDate: string, days: number): string {
  const moment = new Date(`${isoDate}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
}

/** The days a search for the soonest times covers, from today. */
export function soonestDays(): { fromDate: string; toDate: string } {
  const today = clinicToday();
  return { fromDate: today, toDate: addDays(today, SEARCH_DAYS - 1) };
}

/** Where a doctor's room, or a visit, is and whether it has steps, such as "Floor 2, step-free room". */
export function roomOf(room: { floor: number; stepFreeRoom: boolean }): string {
  return `${room.floor === 0 ? "Ground floor" : `Floor ${room.floor}`}, ${room.stepFreeRoom ? "step-free room" : "room has steps"}`;
}

/** One part of a date, such as its weekday. The date is read at noon, so no zone moves it. */
export function datePart(isoDate: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(`${isoDate}T12:00:00Z`));
}

/** The weekdays of the next two weeks: the clinic closes on weekends. */
export function openDays(from: string): string[] {
  return Array.from({ length: SEARCH_DAYS }, (_, index) => addDays(from, index)).filter(
    (day) => !["Sat", "Sun"].includes(datePart(day, { weekday: "short" })),
  );
}

/** A slot's start time, such as "10:30 AM". */
export function timeOf(slot: PublicSlot): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" }).format(new Date(slot.startsAt.iso));
}

/** A slot's day and time, such as "Mon, Dec 21 at 10:30 AM", which never breaks inside the time. */
export function whenOf(slot: PublicSlot): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short", month: "short", day: "numeric" }).format(new Date(slot.startsAt.iso));
  return `${day} at ${timeOf(slot).replace(/\s/, "\u00a0")}`;
}

/** The clinic's date of a slot, as YYYY-MM-DD. */
export function dayOf(slot: PublicSlot): string {
  return isoDay(new Date(slot.startsAt.iso));
}
