/**
 * Data access for the clinic. Server-only: route handlers and server components call it.
 *
 * Every write goes through the pure rules in @careroute/domain/clinic, so the page's own
 * form, the assistant and partner sites all follow the same rules.
 */
import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, lte, ne } from "drizzle-orm";
import type { BookingFacts } from "@careroute/agent-kit/bookings";
import { getDb, type Database } from "@careroute/db";
import { appointments, doctors, slots, specialties } from "@careroute/db/schema/clinic";
import { addDays, createReferenceCode, describeMoment, refuse, serviceDate, serviceTime, succeed, type Result } from "@careroute/domain";
import {
  ACCESS_NEEDS,
  ACCESS_NEED_NAMES,
  APPOINTMENT_CODE_PREFIX,
  CLINIC_FACTS,
  MIN_LEAD_MINUTES,
  checkBooking,
  checkMove,
  checkSlotBookable,
  checkSlotSearch,
  type BookingInput,
  type SlotCheckInput,
  type SlotRecord,
  type SlotSearch,
} from "@careroute/domain/clinic";

import type { BookingReceipt, ClinicCatalog, PublicSlot, StaffAppointment } from "./clinic-types";

/** The most slots one search returns, so a tool result stays small. */
const MAX_SEARCH_RESULTS = 40;

/** Load the public catalog: facts, specialties and doctors. */
export async function loadCatalog(): Promise<ClinicCatalog> {
  const db = getDb();
  const [specialtyRows, doctorRows] = await Promise.all([
    db.select().from(specialties).orderBy(asc(specialties.name)),
    db.select().from(doctors).orderBy(asc(doctors.fullName)),
  ]);
  return { facts: CLINIC_FACTS, specialties: specialtyRows, doctors: doctorRows };
}

/**
 * Search free appointment times.
 *
 * @param search - The parsed search.
 * @param now - The current instant; injectable for tests.
 */
export async function searchSlots(search: SlotSearch, now: Date = new Date()): Promise<Result<{ slots: PublicSlot[]; truncated: boolean }>> {
  const checked = checkSlotSearch(search, now);
  if (!checked.ok) {
    return checked;
  }
  const db = getDb();
  // The window runs from the start of fromDate to the end of toDate, local time, and
  // never earlier than the booking lead time.
  const leadLimit = new Date(now.getTime() + MIN_LEAD_MINUTES * 60_000);
  const dayStart = serviceTime(search.fromDate, "00:00");
  const windowStart = dayStart > leadLimit ? dayStart : leadLimit;
  const windowEnd = serviceTime(addDays(search.toDate, 1), "00:00");

  const filters = [eq(slots.isBooked, false), gte(slots.startsAt, windowStart), lte(slots.startsAt, windowEnd)];
  if (search.doctorId) {
    filters.push(eq(slots.doctorId, search.doctorId));
  }
  if (search.specialtyId) {
    filters.push(eq(doctors.specialtyId, search.specialtyId));
  }
  if (search.stepFreeOnly) {
    filters.push(eq(doctors.stepFreeRoom, true));
  }

  const rows = await db
    .select({
      slotId: slots.id,
      doctorId: doctors.id,
      doctorName: doctors.fullName,
      specialtyId: doctors.specialtyId,
      startsAt: slots.startsAt,
      durationMinutes: slots.durationMinutes,
      floor: doctors.floor,
      stepFreeRoom: doctors.stepFreeRoom,
    })
    .from(slots)
    .innerJoin(doctors, eq(slots.doctorId, doctors.id))
    .where(and(...filters))
    .orderBy(asc(slots.startsAt), asc(doctors.fullName))
    // One extra row tells whether the list was cut.
    .limit(MAX_SEARCH_RESULTS + 1);

  const truncated = rows.length > MAX_SEARCH_RESULTS;
  return succeed({
    slots: rows.slice(0, MAX_SEARCH_RESULTS).map((row) => ({ ...row, startsAt: describeMoment(row.startsAt) })),
    truncated,
  });
}

/**
 * Load the slot record the booking rules need.
 *
 * @param slotId - The slot's id.
 */
async function findSlot(slotId: string): Promise<SlotRecord | null> {
  const [row] = await getDb().select().from(slots).where(eq(slots.id, slotId)).limit(1);
  return row ?? null;
}

/**
 * Check a slot before the visitor is asked to book it, with no personal data: the
 * confirmation dialog and the partner window use it. The booking itself checks again.
 *
 * @param input - The slot id and the access support asked for.
 * @param now - The current instant; injectable for tests.
 */
export async function checkSlot(input: SlotCheckInput, now: Date = new Date()): Promise<Result<{ summary: Omit<BookingReceipt, "code"> }>> {
  const slot = await findSlot(input.slotId);
  const bookable = checkSlotBookable(slot, now);
  if (!bookable.ok) {
    return bookable;
  }
  const accessNeeds = ACCESS_NEEDS.filter((need) => input.accessNeeds.includes(need));
  return succeed({ summary: await describeBooking({ accessNeeds }, bookable.slot) });
}

/**
 * Book an appointment. The slot is claimed and the appointment inserted in one
 * transaction, so two visitors can never book the same slot.
 *
 * @param input - The parsed booking.
 * @param now - The current instant; injectable for tests.
 */
export async function bookAppointment(input: BookingInput, now: Date = new Date()): Promise<Result<{ receipt: BookingReceipt }>> {
  const db = getDb();
  return db.transaction(async (tx) => {
    // Lock the slot row so a concurrent booking waits for this one.
    const [slot] = await tx.select().from(slots).where(eq(slots.id, input.slotId)).for("update").limit(1);
    const checked = checkBooking(input, slot ?? null, now);
    if (!checked.ok) {
      return checked;
    }
    const booking = checked.booking;
    await tx.update(slots).set({ isBooked: true }).where(eq(slots.id, booking.slotId));
    const code = createReferenceCode(APPOINTMENT_CODE_PREFIX);
    await tx.insert(appointments).values({
      code,
      slotId: booking.slotId,
      fullName: booking.fullName,
      phone: booking.phone,
      accessNeeds: booking.accessNeeds,
      note: booking.note,
    });
    // Read inside the same transaction: a second connection could wait on this one.
    const summary = await describeBooking(booking, slot as SlotRecord, tx);
    return succeed({ receipt: { code, ...summary } });
  });
}

/**
 * Build the readable summary of a booking. It leaves out the patient's name and phone:
 * the receipt goes back to the assistant.
 *
 * @param booking - The checked booking.
 * @param slot - Its slot.
 * @param executor - The database or the open transaction to read with.
 */
async function describeBooking(
  booking: Pick<BookingInput, "accessNeeds">,
  slot: SlotRecord,
  executor: Pick<Database, "select"> = getDb(),
): Promise<Omit<BookingReceipt, "code">> {
  const [doctor] = await executor.select().from(doctors).where(eq(doctors.id, slot.doctorId)).limit(1);
  if (!doctor) {
    // A slot always references a doctor (foreign key); reaching this is a data bug.
    throw new Error(`Slot ${slot.id} has no doctor.`);
  }
  return {
    doctorName: doctor.fullName,
    specialtyId: doctor.specialtyId,
    startsAt: describeMoment(slot.startsAt),
    durationMinutes: slot.durationMinutes,
    accessSupport: booking.accessNeeds.map((need) => ACCESS_NEED_NAMES[need]),
    arrival: CLINIC_FACTS.arrival,
    address: CLINIC_FACTS.address,
  };
}

/**
 * An appointment's time, for whoever holds its code. Nothing personal.
 *
 * @param code - The appointment code.
 */
export async function findBooking(code: string): Promise<BookingFacts | null> {
  const [row] = await getDb()
    .select({ startsAt: slots.startsAt, durationMinutes: slots.durationMinutes })
    .from(appointments)
    .innerJoin(slots, eq(slots.id, appointments.slotId))
    .where(eq(appointments.code, code))
    .limit(1);
  return row ? { code, kind: "appointment", startsAt: row.startsAt, endsAt: new Date(row.startsAt.getTime() + row.durationMinutes * 60_000) } : null;
}

/** The most times the front desk is offered when it moves an appointment. */
const MOVE_OPTIONS = 12;

/**
 * An appointment and the next free times with the same doctor, for the front desk.
 *
 * @param code - The appointment code.
 * @param now - The current instant; injectable for tests.
 */
export async function listMoveOptions(code: string, now: Date = new Date()): Promise<Result<{ options: Array<{ slotId: string; startsAt: string }> }>> {
  const db = getDb();
  const [current] = await db.select({ doctorId: slots.doctorId, startsAt: slots.startsAt }).from(appointments).innerJoin(slots, eq(slots.id, appointments.slotId)).where(eq(appointments.code, code)).limit(1);
  if (!current) {
    return refuse("No appointment has that code.", "code");
  }
  const lead = new Date(now.getTime() + MIN_LEAD_MINUTES * 60_000);
  // From the start of the appointment's own day, so a delay of an hour or two is offered first.
  const dayStart = serviceTime(serviceDate(current.startsAt), "00:00");
  const rows = await db
    .select({ slotId: slots.id, startsAt: slots.startsAt })
    .from(slots)
    .where(and(eq(slots.doctorId, current.doctorId), eq(slots.isBooked, false), gte(slots.startsAt, dayStart > lead ? dayStart : lead)))
    .orderBy(asc(slots.startsAt))
    .limit(MOVE_OPTIONS);
  return succeed({ options: rows.map((row) => ({ slotId: row.slotId, startsAt: describeMoment(row.startsAt).label })) });
}

/**
 * Move an appointment to another free time with the same doctor. Both slots are locked,
 * so nobody can take the new one meanwhile.
 *
 * @param input - The appointment code and the new slot.
 * @param now - The current instant; injectable for tests.
 */
export async function moveAppointment(input: { code: string; slotId: string }, now: Date = new Date()): Promise<Result<{ startsAt: string }>> {
  return getDb().transaction(async (tx) => {
    const [appointment] = await tx.select({ id: appointments.id, slotId: appointments.slotId }).from(appointments).where(eq(appointments.code, input.code)).for("update").limit(1);
    const ids = [input.slotId, ...(appointment ? [appointment.slotId] : [])];
    // One order for every transaction, so two moves can never wait for each other.
    const locked = await tx.select().from(slots).where(inArray(slots.id, ids)).orderBy(asc(slots.id)).for("update");
    const slotOf = (id: string | undefined) => locked.find((slot) => slot.id === id) ?? null;
    const checked = checkMove(slotOf(appointment?.slotId), slotOf(input.slotId), now);
    if (!checked.ok || !appointment) {
      return checked.ok ? refuse("No appointment has that code.", "code") : checked;
    }
    await tx.update(slots).set({ isBooked: true }).where(eq(slots.id, checked.slot.id));
    await tx.update(appointments).set({ slotId: checked.slot.id }).where(eq(appointments.id, appointment.id));
    await tx.update(slots).set({ isBooked: false }).where(eq(slots.id, appointment.slotId));
    return succeed({ startsAt: describeMoment(checked.slot.startsAt).label });
  });
}

/**
 * Erase the name, phone and note of appointments that are over.
 *
 * @param before - Appointments that started before this moment.
 */
export async function erasePersonalDetails(before: Date): Promise<void> {
  const db = getDb();
  const past = db.select({ id: slots.id }).from(slots).where(lt(slots.startsAt, before));
  await db.update(appointments).set({ fullName: "", phone: "", note: "" }).where(and(ne(appointments.fullName, ""), inArray(appointments.slotId, past)));
}

/** The most bookings the staff view lists. */
const STAFF_VIEW_LIMIT = 12;

/**
 * The newest bookings, for the clinic staff view (/staff). It shows what the front desk
 * needs to prepare (time, doctor, access support) and part of the code, never the
 * patient's name or phone: the view is public in this demo.
 */
export async function listRecentAppointments(): Promise<StaffAppointment[]> {
  const rows = await getDb()
    .select({
      code: appointments.code,
      accessNeeds: appointments.accessNeeds,
      createdAt: appointments.createdAt,
      startsAt: slots.startsAt,
      doctorName: doctors.fullName,
      specialtyId: doctors.specialtyId,
    })
    .from(appointments)
    .innerJoin(slots, eq(slots.id, appointments.slotId))
    .innerJoin(doctors, eq(doctors.id, slots.doctorId))
    .orderBy(desc(appointments.createdAt))
    .limit(STAFF_VIEW_LIMIT);
  return rows.map((row) => ({
    // Whoever has the code can move the appointment, so this public page shows part of it.
    codeHint: `${row.code.slice(0, 4)}••••${row.code.slice(-1)}`,
    doctorName: row.doctorName,
    specialtyId: row.specialtyId,
    startsAt: describeMoment(row.startsAt),
    accessSupport: row.accessNeeds.map((need) => ACCESS_NEED_NAMES[need as keyof typeof ACCESS_NEED_NAMES] ?? need),
    bookedAt: row.createdAt.toISOString(),
  }));
}

/** The ids the catalog offers, for action schemas (enums stop the model inventing ids). */
export async function catalogIds(): Promise<{ specialtyIds: string[]; doctorIds: string[] }> {
  const catalog = await loadCatalog();
  return {
    specialtyIds: catalog.specialties.map((specialty) => specialty.id),
    doctorIds: catalog.doctors.map((doctor) => doctor.id),
  };
}
