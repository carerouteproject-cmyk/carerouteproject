/**
 * Riverbend Health Clinic tables, in their own Postgres schema "clinic".
 *
 * Each service owns a separate schema, so the services stay independent: they could be
 * split into separate databases later without changing their code.
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const clinicSchema = pgSchema("clinic");

/** Medical specialties the clinic offers, such as cardiology. */
export const specialties = clinicSchema.table("specialties", {
  /** Stable slug used as the action id, such as "cardiology". */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
});

/** Doctors who see patients at the clinic. */
export const doctors = clinicSchema.table(
  "doctors",
  {
    /** Stable slug used as the action id, such as "dr-amara-okafor". */
    id: text("id").primaryKey(),
    fullName: text("full_name").notNull(),
    specialtyId: text("specialty_id")
      .notNull()
      .references(() => specialties.id),
    /** Languages the doctor consults in, such as ["English", "Spanish"]. */
    languages: text("languages").array().notNull(),
    /** The consulting room is reachable without steps. */
    stepFreeRoom: boolean("step_free_room").notNull(),
    floor: integer("floor").notNull(),
  },
  (table) => [index("doctors_specialty_idx").on(table.specialtyId)],
);

/** Appointment times the clinic publishes. A slot holds at most one appointment. */
export const slots = clinicSchema.table(
  "slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    doctorId: text("doctor_id")
      .notNull()
      .references(() => doctors.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    /** Set in the same statement that inserts the appointment, so a slot is never double-booked. */
    isBooked: boolean("is_booked").notNull().default(false),
  },
  (table) => [
    uniqueIndex("slots_doctor_start_unique").on(table.doctorId, table.startsAt),
    index("slots_search_idx").on(table.startsAt, table.isBooked),
    check("slots_duration_positive", sql`${table.durationMinutes} > 0`),
  ],
);

/**
 * Booked appointments. These rows hold personal data: only the clinic's own server
 * reads them, and no action returns another person's appointment.
 */
export const appointments = clinicSchema.table(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public reference such as "CL-7KQ2M9": the only value an agent may repeat. */
    code: text("code").notNull(),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => slots.id),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    accessNeeds: text("access_needs").array().notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("appointments_code_unique").on(table.code), uniqueIndex("appointments_slot_unique").on(table.slotId)],
);
