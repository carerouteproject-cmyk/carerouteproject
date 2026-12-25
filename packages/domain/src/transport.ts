/**
 * Business rules of Riverbend Rides, the demo city's accessible ride service.
 *
 * Pure functions only: the rides site's API routes load records from Postgres and pass
 * them here, so the page's own form, its assistant and partner sites (such as CareRoute)
 * all follow the same rules.
 *
 * Agents plan rides by zone. Street addresses are personal data: the visitor types them
 * on the rides site's own form or booking window, never through a partner's agent.
 */
import { z } from "zod";
import { ZONE_IDS, travelMinutes, type ZoneId } from "./city";
import { CLOCK_PATTERN, addDays, clockMinutes, isIsoDate, serviceClock, serviceDate, serviceTime, today } from "./dates";
import { checkFullName, checkPhone } from "./people";
import { refuse, succeed, type Refusal, type Result } from "./result";

/** Public facts about the ride service. Fictional. */
export const RIDES_FACTS = {
  name: "Riverbend Rides",
  phone: "+1 555 0100 3000",
  serviceHours: "Every day, pickups from 7:00 AM to 8:30 PM.",
  serviceArea: "All six zones of Riverbend: Downtown, Northside, Eastgate, Lakeshore, Old Town and Hillcrest.",
  accessibility:
    "Wheelchair-accessible vans with ramps, drivers trained to help door to door, and room for service animals. Fares are fixed when you book.",
  pickupAdvice: "Your driver waits 5 minutes at the pickup address and calls your phone on arrival.",
} as const;

/** Prefix of every ride code, such as "RR-7KQ2M9". */
export const RIDE_CODE_PREFIX = "RR";

/** How many days ahead rides can be booked. */
export const BOOKING_HORIZON_DAYS = 30;

/** A ride must be booked at least this many minutes before pickup. */
export const MIN_LEAD_MINUTES = 60;

/** First and last pickup times of the day, inclusive. */
export const FIRST_PICKUP = "07:00";
export const LAST_PICKUP = "20:30";

/** Pickups are scheduled on this grid, such as 9:00, 9:15, 9:30. */
export const PICKUP_STEP_MINUTES = 15;

/** For "arrive by" rides, the passenger arrives at least this early. */
export const ARRIVAL_BUFFER_MINUTES = 10;

/** After drop-off, a vehicle needs this long before its next pickup. */
export const TURNAROUND_MINUTES = 15;

/** Longest address and note the forms accept. */
export const ADDRESS_MAX_LENGTH = 120;
export const NOTE_MAX_LENGTH = 300;

/** Help a driver can give, on top of the vehicle type. */
export const ASSISTANCE_OPTIONS = ["door-to-door", "bags", "service-animal", "foldable-mobility-aid"] as const;

/** One kind of help. */
export type AssistanceOption = (typeof ASSISTANCE_OPTIONS)[number];

/** Readable names of each kind of help. */
export const ASSISTANCE_NAMES: Record<AssistanceOption, string> = {
  "door-to-door": "Driver walks with you to and from the door",
  bags: "Help with bags",
  "service-animal": "A service animal rides along",
  "foldable-mobility-aid": "Room for a foldable wheelchair or walker",
};

/** How the time of a ride request is meant. */
export const TIME_MEANINGS = ["pickup", "arrive-by"] as const;

/** The ride type fields the rules need (a row of transport.ride_types). */
export interface RideTypeRecord {
  id: string;
  name: string;
  wheelchairAccessible: boolean;
  maxPassengers: number;
  fleetSize: number;
  baseFareCents: number;
  perMinuteCents: number;
}

/** A ride request: the part an agent may know. No addresses, names or phones. */
export const rideQuoteSchema = z.object({
  rideTypeId: z.string().min(1).max(40),
  fromZone: z.enum(ZONE_IDS),
  toZone: z.enum(ZONE_IDS),
  /** The calendar date, YYYY-MM-DD. */
  date: z.string(),
  /** A 24-hour time, HH:MM. Its meaning is set by timeMeans. */
  time: z.string(),
  /** "pickup": be picked up at `time`. "arrive-by": arrive no later than `time`. */
  timeMeans: z.enum(TIME_MEANINGS).default("pickup"),
  passengers: z.number().int().min(1).max(6).default(1),
});

/** A parsed ride request. */
export type RideQuoteInput = z.infer<typeof rideQuoteSchema>;

/** A booking: the request plus what only the visitor types on the rides site. */
export const rideBookingSchema = rideQuoteSchema.extend({
  pickupAddress: z.string(),
  dropoffAddress: z.string(),
  fullName: z.string(),
  phone: z.string(),
  assistance: z.array(z.enum(ASSISTANCE_OPTIONS)).max(ASSISTANCE_OPTIONS.length).default([]),
  note: z.string().max(NOTE_MAX_LENGTH).default(""),
});

/** A parsed booking. */
export type RideBookingInput = z.infer<typeof rideBookingSchema>;

/** The schedule and price of a ride, worked out by the rules. */
export interface RidePlan {
  rideTypeId: string;
  fromZone: ZoneId;
  toZone: ZoneId;
  passengers: number;
  pickupAt: Date;
  arrivalAt: Date;
  /** When the vehicle is free again; used for the fleet capacity check. */
  busyUntil: Date;
  travelMinutes: number;
  fareCents: number;
}

/**
 * Round an instant down to the pickup grid.
 *
 * @param moment - Any instant.
 */
function floorToPickupStep(moment: Date): Date {
  const step = PICKUP_STEP_MINUTES * 60_000;
  return new Date(Math.floor(moment.getTime() / step) * step);
}

/**
 * Work out a ride's pickup, arrival and fare, and check them against the service's
 * rules. Changes nothing; the fleet's capacity is checked separately, against bookings.
 *
 * @param input - The parsed request.
 * @param rideType - The ride type record, or null when the id matches none.
 * @param now - The current instant; injectable for tests.
 * @returns The plan, or a refusal that names the field.
 */
export function planRide(input: RideQuoteInput, rideType: RideTypeRecord | null, now: Date = new Date()): Result<{ plan: RidePlan }> {
  if (rideType === null) {
    return refuse("That ride type does not exist. Read the ride types again.", "rideTypeId");
  }
  if (!isIsoDate(input.date)) {
    return refuse("The date must be a real date in the form YYYY-MM-DD.", "date");
  }
  if (!CLOCK_PATTERN.test(input.time)) {
    return refuse("The time must be a 24-hour time in the form HH:MM, such as 09:30.", "time");
  }
  if (input.passengers > rideType.maxPassengers) {
    return refuse(`The ${rideType.name.toLowerCase()} carries at most ${rideType.maxPassengers} passengers.`, "passengers");
  }

  const minutes = travelMinutes(input.fromZone, input.toZone);
  const anchor = serviceTime(input.date, input.time);
  let pickupAt: Date;
  if (input.timeMeans === "arrive-by") {
    // Leave early enough to arrive with a margin, on the pickup grid.
    pickupAt = floorToPickupStep(new Date(anchor.getTime() - (minutes + ARRIVAL_BUFFER_MINUTES) * 60_000));
  } else {
    if (clockMinutes(input.time) % PICKUP_STEP_MINUTES !== 0) {
      return refuse(`Pickups are every ${PICKUP_STEP_MINUTES} minutes, such as 9:00, 9:15 or 9:30.`, "time");
    }
    pickupAt = anchor;
  }

  const pickupClock = serviceClock(pickupAt);
  if (clockMinutes(pickupClock) < clockMinutes(FIRST_PICKUP) || clockMinutes(pickupClock) > clockMinutes(LAST_PICKUP)) {
    return refuse(`Pickups run from ${FIRST_PICKUP} to ${LAST_PICKUP}. This ride would need a pickup at ${pickupClock}.`, "time");
  }
  const earliest = new Date(now.getTime() + MIN_LEAD_MINUTES * 60_000);
  if (pickupAt < earliest) {
    return refuse(`Rides must be booked at least ${MIN_LEAD_MINUTES} minutes before pickup.`, "time");
  }
  const lastDay = addDays(today(now).date, BOOKING_HORIZON_DAYS);
  if (serviceDate(pickupAt) > lastDay) {
    return refuse(`Rides can be booked up to ${lastDay}.`, "date");
  }

  const arrivalAt = new Date(pickupAt.getTime() + minutes * 60_000);
  return succeed({
    plan: {
      rideTypeId: rideType.id,
      fromZone: input.fromZone,
      toZone: input.toZone,
      passengers: input.passengers,
      pickupAt,
      arrivalAt,
      busyUntil: new Date(arrivalAt.getTime() + TURNAROUND_MINUTES * 60_000),
      travelMinutes: minutes,
      fareCents: rideType.baseFareCents + rideType.perMinuteCents * minutes,
    },
  });
}

/**
 * Check whether the fleet has a free vehicle for a plan.
 *
 * @param rideType - The ride type.
 * @param overlappingRides - Booked rides of this type whose vehicle time overlaps the plan.
 */
export function checkCapacity(rideType: RideTypeRecord, overlappingRides: number): Result<object> {
  if (overlappingRides >= rideType.fleetSize) {
    return refuse(`Every ${rideType.name.toLowerCase()} is booked at that time. Try 30 minutes earlier or later, or another ride type.`, "time");
  }
  return succeed({});
}

/**
 * Normalize and check an address the visitor typed.
 *
 * @param raw - The address as typed.
 * @param field - "pickupAddress" or "dropoffAddress".
 */
function checkAddress(raw: string, field: "pickupAddress" | "dropoffAddress"): { ok: true; value: string } | Refusal {
  const value = raw.trim().replace(/\s+/g, " ");
  const which = field === "pickupAddress" ? "pickup" : "drop-off";
  if (value.length < 5) {
    return refuse(`Please enter the ${which} address, with the street and number.`, field);
  }
  if (value.length > ADDRESS_MAX_LENGTH) {
    return refuse(`The ${which} address can have at most ${ADDRESS_MAX_LENGTH} characters.`, field);
  }
  return { ok: true, value };
}

/**
 * Check a booking: the ride plan, then the visitor's details. Changes nothing.
 *
 * The irreversible booking runs this first, and so do the confirmation dialog and the
 * partner booking window, so a visitor never confirms a ride the service refuses.
 *
 * @param input - The parsed booking.
 * @param rideType - The ride type record, or null.
 * @param now - The current instant; injectable for tests.
 * @returns The normalized booking and its plan, or a refusal.
 */
export function checkRideBooking(
  input: RideBookingInput,
  rideType: RideTypeRecord | null,
  now: Date = new Date(),
): Result<{ booking: RideBookingInput; plan: RidePlan }> {
  const planned = planRide(input, rideType, now);
  if (!planned.ok) {
    return planned;
  }
  const pickupAddress = checkAddress(input.pickupAddress, "pickupAddress");
  if (!pickupAddress.ok) {
    return pickupAddress;
  }
  const dropoffAddress = checkAddress(input.dropoffAddress, "dropoffAddress");
  if (!dropoffAddress.ok) {
    return dropoffAddress;
  }
  const name = checkFullName(input.fullName, "passenger");
  if (!name.ok) {
    return name;
  }
  const phone = checkPhone(input.phone);
  if (!phone.ok) {
    return phone;
  }
  return succeed({
    booking: {
      ...input,
      pickupAddress: pickupAddress.value,
      dropoffAddress: dropoffAddress.value,
      fullName: name.value,
      phone: phone.value,
      // A stable order, whatever order the form sent.
      assistance: ASSISTANCE_OPTIONS.filter((option) => input.assistance.includes(option)),
      note: input.note.trim(),
    },
    plan: planned.plan,
  });
}

/** Input of a ride change: the ride's code, and when the passenger now needs it. */
export const rideChangeSchema = rideQuoteSchema.pick({ date: true, time: true, timeMeans: true }).extend({ code: z.string().min(4).max(24) });

/** A parsed ride change. */
export type RideChangeInput = z.infer<typeof rideChangeSchema>;

/** The booked ride's fields a change needs. */
export interface BookedRide {
  fromZone: ZoneId;
  toZone: ZoneId;
  passengers: number;
  pickupAt: Date;
}

/**
 * Work out a booked ride at another time, with the same trip, vehicle and people.
 * Changes nothing; the fleet's capacity is checked separately.
 *
 * @param input - When the passenger now needs the ride.
 * @param ride - The booked ride, or null when no ride has the code.
 * @param rideType - Its ride type.
 * @param now - The current instant; injectable for tests.
 */
export function planRideChange(input: RideChangeInput, ride: BookedRide | null, rideType: RideTypeRecord | null, now: Date = new Date()): Result<{ plan: RidePlan }> {
  if (ride === null) {
    return refuse("No ride has that code.", "code");
  }
  if (ride.pickupAt <= now) {
    return refuse("That ride has already started, so it cannot be changed.", "code");
  }
  const { fromZone, toZone, passengers } = ride;
  const { date, time, timeMeans } = input;
  return planRide({ rideTypeId: rideType?.id ?? "", fromZone, toZone, passengers, date, time, timeMeans }, rideType, now);
}
