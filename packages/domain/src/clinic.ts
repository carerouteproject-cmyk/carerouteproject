/**
 * Business rules of Riverbend Health Clinic.
 *
 * Pure functions only: the clinic's API routes load records from Postgres and pass them
 * here, so the same rules run for the page's own form, the assistant and partner sites.
 */
import { z } from "zod";
import { addDays, isIsoDate, today } from "./dates";
import { checkFullName, checkPhone } from "./people";
import { refuse, succeed, type Refusal, type Result } from "./result";

/**
 * Public facts about the clinic, shown on its page and returned by its read actions.
 * Fictional: Riverbend is a made-up city.
 */
export const CLINIC_FACTS = {
  name: "Riverbend Health Clinic",
  zoneId: "downtown",
  address: "120 Harbor Avenue, Downtown, Riverbend",
  phone: "+1 555 0100 2000",
  openingHours: "Monday to Friday, 9:00 AM to 4:30 PM. Closed on weekends.",
  accessibility:
    "Step-free entrance on Harbor Avenue, elevators to every floor, accessible restrooms on each floor, and a drop-off bay at the main door. Sign language interpreters and large-print documents on request when booking.",
  arrival: "Please arrive 10 minutes early. Bring your health card and the list of medicines you take.",
} as const;

/** Prefix of every appointment code, such as "CL-7KQ2M9". */
export const APPOINTMENT_CODE_PREFIX = "CL";

/** How many days ahead the clinic publishes its calendar. */
export const BOOKING_HORIZON_DAYS = 30;

/** The widest date range one slot search may cover. */
export const MAX_SEARCH_DAYS = 14;

/** A slot must start at least this many minutes after booking, so the clinic can prepare. */
export const MIN_LEAD_MINUTES = 120;

/** Longest free-text note a booking accepts. */
export const NOTE_MAX_LENGTH = 300;

/** Support the clinic can arrange for a visit. */
export const ACCESS_NEEDS = ["wheelchair", "sign-language", "large-print", "companion"] as const;

/** One kind of access support. */
export type AccessNeed = (typeof ACCESS_NEEDS)[number];

/** Readable names for each access need. */
export const ACCESS_NEED_NAMES: Record<AccessNeed, string> = {
  wheelchair: "Wheelchair access",
  "sign-language": "Sign language interpreter",
  "large-print": "Large-print documents",
  companion: "A companion joins the visit",
};

/** Input of a slot search, shared by the API route and the assistant's action. */
export const slotSearchSchema = z.object({
  specialtyId: z.string().min(1).max(40).optional(),
  doctorId: z.string().min(1).max(40).optional(),
  fromDate: z.string(),
  toDate: z.string(),
  /** Keep only rooms reachable without steps. */
  stepFreeOnly: z.boolean().optional(),
});

/** A validated slot search. */
export type SlotSearch = z.infer<typeof slotSearchSchema>;

/** Input of a booking, as the clinic's own form sends it. */
export const bookingSchema = z.object({
  slotId: z.string().uuid(),
  fullName: z.string(),
  phone: z.string(),
  accessNeeds: z.array(z.enum(ACCESS_NEEDS)).max(ACCESS_NEEDS.length).default([]),
  note: z.string().max(NOTE_MAX_LENGTH).default(""),
});

/** A booking request after schema parsing. */
export type BookingInput = z.infer<typeof bookingSchema>;

/** The slot fields the booking rules need. */
export interface SlotRecord {
  id: string;
  doctorId: string;
  startsAt: Date;
  durationMinutes: number;
  isBooked: boolean;
}

/**
 * Check a slot search before it runs.
 *
 * @param search - The parsed search.
 * @param now - The current instant; injectable for tests.
 * @returns The search, or a refusal that names the field.
 */
export function checkSlotSearch(search: SlotSearch, now: Date = new Date()): Result<{ search: SlotSearch }> {
  if (!search.specialtyId && !search.doctorId) {
    return refuse("Choose a specialty or a doctor to search for appointments.", "specialtyId");
  }
  if (!isIsoDate(search.fromDate)) {
    return refuse("The start date must be a real date in the form YYYY-MM-DD.", "fromDate");
  }
  if (!isIsoDate(search.toDate)) {
    return refuse("The end date must be a real date in the form YYYY-MM-DD.", "toDate");
  }
  const first = today(now).date;
  const last = addDays(first, BOOKING_HORIZON_DAYS);
  if (search.toDate < search.fromDate) {
    return refuse("The end date must be on or after the start date.", "toDate");
  }
  if (search.fromDate < first) {
    return refuse(`Appointments can be searched from today (${first}) on.`, "fromDate");
  }
  if (search.fromDate > last) {
    return refuse(`The clinic publishes its calendar only up to ${last}.`, "fromDate");
  }
  if (addDays(search.fromDate, MAX_SEARCH_DAYS - 1) < search.toDate) {
    return refuse(`One search can cover at most ${MAX_SEARCH_DAYS} days.`, "toDate");
  }
  return succeed({ search });
}

/**
 * Check a booking against the slot it asks for. Changes nothing.
 *
 * This is the one read-only check the irreversible booking runs first, and the
 * confirmation dialog runs too, so a visitor never confirms a booking the clinic refuses.
 *
 * @param input - The parsed booking.
 * @param slot - The slot record, or null when the id matches none.
 * @param now - The current instant; injectable for tests.
 * @returns The normalized booking, or a refusal.
 */
export function checkBooking(
  input: BookingInput,
  slot: SlotRecord | null,
  now: Date = new Date(),
): Result<{ booking: BookingInput }> | Refusal {
  const bookable = checkSlotBookable(slot, now);
  if (!bookable.ok) {
    return bookable;
  }
  const name = checkFullName(input.fullName);
  if (!name.ok) {
    return name;
  }
  const phone = checkPhone(input.phone);
  if (!phone.ok) {
    return phone;
  }
  // Keep the visitor's choices in a stable order, whatever order the form sent them in.
  const accessNeeds = ACCESS_NEEDS.filter((need) => input.accessNeeds.includes(need));
  return succeed({
    booking: {
      ...input,
      fullName: name.value,
      phone: phone.value,
      accessNeeds,
      note: input.note.trim(),
    },
  });
}

/**
 * Check that a slot can still be booked: it exists, is free and is far enough ahead.
 * Needs no personal data, so a read-only check can run it before the visitor is asked.
 *
 * @param slot - The slot, or null when the id matched none.
 * @param now - The current instant; injectable for tests.
 */
export function checkSlotBookable(slot: SlotRecord | null, now: Date = new Date()): Result<{ slot: SlotRecord }> | Refusal {
  if (slot === null) {
    return refuse("That appointment time does not exist. Search for times again.", "slotId");
  }
  if (slot.isBooked) {
    return refuse("That appointment time was just taken. Search for times again.", "slotId");
  }
  const earliest = new Date(now.getTime() + MIN_LEAD_MINUTES * 60_000);
  if (slot.startsAt < earliest) {
    return refuse(`Appointments must be booked at least ${MIN_LEAD_MINUTES / 60} hours ahead.`, "slotId");
  }
  return succeed({ slot });
}

/** Input of a move: the appointment's code is what gives the right to move it. */
export const appointmentMoveSchema = z.object({ code: z.string().min(4).max(24), slotId: z.string().uuid() });

/**
 * Check that the front desk can move an appointment to another time. Changes nothing.
 *
 * @param current - The appointment's slot, or null when no appointment has the code.
 * @param next - The slot asked for, or null when the id matched none.
 * @param now - The current instant; injectable for tests.
 */
export function checkMove(current: SlotRecord | null, next: SlotRecord | null, now: Date = new Date()): Result<{ slot: SlotRecord }> | Refusal {
  if (current === null) {
    return refuse("No appointment has that code.", "code");
  }
  if (current.startsAt <= now) {
    return refuse("That appointment has already started, so it cannot be moved.", "code");
  }
  if (next && next.id === current.id) {
    return refuse("The appointment is already at that time.", "slotId");
  }
  if (next && next.doctorId !== current.doctorId) {
    return refuse("An appointment can only be moved to another time with the same doctor.", "slotId");
  }
  return checkSlotBookable(next, now);
}

/** The read-only slot check's input: no personal data, since it travels in a URL. */
export const slotCheckSchema = bookingSchema.pick({ slotId: true, accessNeeds: true });

/** A slot check request after schema parsing. */
export type SlotCheckInput = z.infer<typeof slotCheckSchema>;
