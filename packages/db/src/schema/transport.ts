/**
 * Riverbend Rides tables, in their own Postgres schema "transport".
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const transportSchema = pgSchema("transport");

/** The kinds of vehicle the service runs, each with its own fleet and fare. */
export const rideTypes = transportSchema.table(
  "ride_types",
  {
    /** Stable slug used as the action id, such as "accessible-van". */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    /** The passenger can stay seated in their wheelchair (ramp or lift). */
    wheelchairAccessible: boolean("wheelchair_accessible").notNull(),
    maxPassengers: integer("max_passengers").notNull(),
    /** Vehicles of this type on the road at once: the capacity of any time window. */
    fleetSize: integer("fleet_size").notNull(),
    baseFareCents: integer("base_fare_cents").notNull(),
    perMinuteCents: integer("per_minute_cents").notNull(),
  },
  (table) => [
    check("ride_types_positive", sql`${table.maxPassengers} > 0 and ${table.fleetSize} > 0`),
    check("ride_types_fares", sql`${table.baseFareCents} >= 0 and ${table.perMinuteCents} >= 0`),
  ],
);

/**
 * Booked rides. These rows hold personal data (names, phones, addresses): only the
 * rides site's own server reads them, and no action returns another person's ride.
 */
export const rides = transportSchema.table(
  "rides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public reference such as "RR-7KQ2M9": the only value an agent may repeat. */
    code: text("code").notNull(),
    rideTypeId: text("ride_type_id")
      .notNull()
      .references(() => rideTypes.id),
    fromZone: text("from_zone").notNull(),
    toZone: text("to_zone").notNull(),
    pickupAt: timestamp("pickup_at", { withTimezone: true }).notNull(),
    arrivalAt: timestamp("arrival_at", { withTimezone: true }).notNull(),
    /** When the vehicle is free again; capacity checks compare against it. */
    busyUntil: timestamp("busy_until", { withTimezone: true }).notNull(),
    passengers: integer("passengers").notNull(),
    fareCents: integer("fare_cents").notNull(),
    pickupAddress: text("pickup_address").notNull(),
    dropoffAddress: text("dropoff_address").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    assistance: text("assistance").array().notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("rides_code_unique").on(table.code),
    // Capacity checks look up a ride type's rides around a time.
    index("rides_capacity_idx").on(table.rideTypeId, table.pickupAt, table.busyUntil),
    check("rides_times_ordered", sql`${table.pickupAt} < ${table.arrivalAt} and ${table.arrivalAt} <= ${table.busyUntil}`),
  ],
);
