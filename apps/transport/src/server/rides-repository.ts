/**
 * Data access for Riverbend Rides. Server-only.
 *
 * Every write goes through the pure rules in @careroute/domain/transport, so the page's
 * own form, its assistant and partner sites all follow the same rules.
 */
import "server-only";
import { and, asc, count, eq, gt, lt, sql } from "drizzle-orm";
import { getDb, type Database } from "@careroute/db";
import { rideTypes, rides } from "@careroute/db/schema/transport";
import { ZONE_NAMES, createReferenceCode, describeAmount, describeMoment, listZones, succeed, type Result } from "@careroute/domain";
import {
  ASSISTANCE_NAMES,
  ASSISTANCE_OPTIONS,
  RIDES_FACTS,
  RIDE_CODE_PREFIX,
  checkCapacity,
  checkRideBooking,
  planRide,
  type RideBookingInput,
  type RidePlan,
  type RideQuoteInput,
  type RideTypeRecord,
} from "@careroute/domain/transport";
import type { RideQuote, RideReceipt, RidesInfo } from "./rides-types";

/** Something that can run a select: the database or an open transaction. */
type Executor = Pick<Database, "select">;

/** Load the public information: facts, ride types, zones and the help drivers give. */
export async function loadInfo(): Promise<RidesInfo> {
  const rows = await getDb().select().from(rideTypes).orderBy(asc(rideTypes.baseFareCents));
  return {
    facts: RIDES_FACTS,
    // The fleet size is operational detail, not something the page shows.
    rideTypes: rows.map(({ fleetSize: _fleetSize, ...publicFields }) => publicFields),
    zones: listZones(),
    assistance: ASSISTANCE_OPTIONS.map((id) => ({ id, name: ASSISTANCE_NAMES[id] })),
  };
}

/**
 * Load one ride type.
 *
 * @param id - The ride type id.
 * @param executor - The database or an open transaction.
 */
async function findRideType(id: string, executor: Executor = getDb()): Promise<RideTypeRecord | null> {
  const [row] = await executor.select().from(rideTypes).where(eq(rideTypes.id, id)).limit(1);
  return row ?? null;
}

/**
 * Count booked rides of a type whose vehicle time overlaps a plan's.
 *
 * @param plan - The planned ride.
 * @param executor - The database or an open transaction.
 */
async function overlappingRides(plan: RidePlan, executor: Executor = getDb()): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(rides)
    .where(and(eq(rides.rideTypeId, plan.rideTypeId), lt(rides.pickupAt, plan.busyUntil), gt(rides.busyUntil, plan.pickupAt)));
  return row?.total ?? 0;
}

/**
 * Describe a plan for the visitor and the agent: no addresses, names or phones.
 *
 * @param plan - The planned ride.
 * @param rideType - Its ride type.
 */
function describePlan(plan: RidePlan, rideType: RideTypeRecord): RideQuote {
  return {
    rideTypeId: rideType.id,
    rideTypeName: rideType.name,
    fromZone: ZONE_NAMES[plan.fromZone],
    toZone: ZONE_NAMES[plan.toZone],
    passengers: plan.passengers,
    pickupAt: describeMoment(plan.pickupAt),
    arrivalAt: describeMoment(plan.arrivalAt),
    travelMinutes: plan.travelMinutes,
    fare: describeAmount(plan.fareCents),
  };
}

/**
 * Price a ride and check a vehicle is free. Changes nothing.
 *
 * @param input - The parsed request.
 * @param now - The current instant; injectable for tests.
 */
export async function quoteRide(input: RideQuoteInput, now: Date = new Date()): Promise<Result<{ quote: RideQuote }>> {
  const rideType = await findRideType(input.rideTypeId);
  const planned = planRide(input, rideType, now);
  if (!planned.ok) {
    return planned;
  }
  const capacity = checkCapacity(rideType as RideTypeRecord, await overlappingRides(planned.plan));
  if (!capacity.ok) {
    return capacity;
  }
  return succeed({ quote: describePlan(planned.plan, rideType as RideTypeRecord) });
}

/**
 * Check a whole booking, details included, without making it.
 *
 * @param input - The parsed booking.
 * @param now - The current instant; injectable for tests.
 */
export async function previewRide(input: RideBookingInput, now: Date = new Date()): Promise<Result<{ quote: RideQuote; assistance: string[] }>> {
  const rideType = await findRideType(input.rideTypeId);
  const checked = checkRideBooking(input, rideType, now);
  if (!checked.ok) {
    return checked;
  }
  const capacity = checkCapacity(rideType as RideTypeRecord, await overlappingRides(checked.plan));
  if (!capacity.ok) {
    return capacity;
  }
  return succeed({
    quote: describePlan(checked.plan, rideType as RideTypeRecord),
    assistance: checked.booking.assistance.map((option) => ASSISTANCE_NAMES[option]),
  });
}

/**
 * Book a ride. A transaction-scoped advisory lock per ride type serializes bookings of
 * that type, so two visitors can never take the last free vehicle together.
 *
 * @param input - The parsed booking.
 * @param now - The current instant; injectable for tests.
 */
export async function bookRide(input: RideBookingInput, now: Date = new Date()): Promise<Result<{ receipt: RideReceipt }>> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`transport:${input.rideTypeId}`}))`);
    const rideType = await findRideType(input.rideTypeId, tx);
    const checked = checkRideBooking(input, rideType, now);
    if (!checked.ok) {
      return checked;
    }
    const { booking, plan } = checked;
    const capacity = checkCapacity(rideType as RideTypeRecord, await overlappingRides(plan, tx));
    if (!capacity.ok) {
      return capacity;
    }
    const code = createReferenceCode(RIDE_CODE_PREFIX);
    await tx.insert(rides).values({
      code,
      rideTypeId: plan.rideTypeId,
      fromZone: plan.fromZone,
      toZone: plan.toZone,
      pickupAt: plan.pickupAt,
      arrivalAt: plan.arrivalAt,
      busyUntil: plan.busyUntil,
      passengers: plan.passengers,
      fareCents: plan.fareCents,
      pickupAddress: booking.pickupAddress,
      dropoffAddress: booking.dropoffAddress,
      fullName: booking.fullName,
      phone: booking.phone,
      assistance: booking.assistance,
      note: booking.note,
    });
    return succeed({
      receipt: {
        code,
        ...describePlan(plan, rideType as RideTypeRecord),
        assistance: booking.assistance.map((option) => ASSISTANCE_NAMES[option]),
        pickupAdvice: RIDES_FACTS.pickupAdvice,
      },
    });
  });
}
