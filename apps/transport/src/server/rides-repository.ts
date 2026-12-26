/**
 * Data access for Riverbend Rides. Server-only.
 *
 * Every write goes through the pure rules in @careroute/domain/transport, so the page's
 * own form, its assistant and partner sites all follow the same rules.
 */
import "server-only";
import { and, asc, count, eq, gt, lt, ne, sql } from "drizzle-orm";
import type { BookingFacts } from "@careroute/agent-kit/bookings";
import { getDb, type Database } from "@careroute/db";
import { rideTypes, rides } from "@careroute/db/schema/transport";
import { ZONE_NAMES, createReferenceCode, describeAmount, describeMoment, isZoneId, listZones, succeed, type Result } from "@careroute/domain";
import {
  ASSISTANCE_NAMES,
  ASSISTANCE_OPTIONS,
  RIDES_FACTS,
  RIDE_CODE_PREFIX,
  checkCapacity,
  checkRideBooking,
  planRide,
  planRideChange,
  type RideChangeInput,
  type RideBookingInput,
  type RidePlan,
  type RideQuoteInput,
  type RideTypeRecord,
} from "@careroute/domain/transport";
import type { RideQuote, RideReceipt, RidesInfo } from "./rides-types";

/** How much earlier than asked a moved ride may arrive, in minutes, when no vehicle is free. */
const MOST_EARLIER = 60;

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
 * @param exceptCode - A ride to leave out: the one being changed.
 */
async function overlappingRides(plan: RidePlan, executor: Executor = getDb(), exceptCode = ""): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(rides)
    .where(and(eq(rides.rideTypeId, plan.rideTypeId), lt(rides.pickupAt, plan.busyUntil), gt(rides.busyUntil, plan.pickupAt), ne(rides.code, exceptCode)));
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

/**
 * A ride's times, for whoever holds its code. Nothing personal.
 *
 * @param code - The ride code.
 */
export async function findBooking(code: string): Promise<BookingFacts | null> {
  const [row] = await getDb().select({ startsAt: rides.pickupAt, endsAt: rides.arrivalAt }).from(rides).where(eq(rides.code, code)).limit(1);
  return row ? { code, kind: "ride", ...row } : null;
}

/**
 * Plan a booked ride at another time, and check a vehicle is free.
 *
 * @param input - The ride's code and when it is needed now.
 * @param now - The current instant.
 * @param executor - The database or an open transaction.
 */
async function planChange(input: RideChangeInput, now: Date, executor: Executor): Promise<Result<{ plan: RidePlan; current: RideQuote; next: RideQuote }>> {
  const [ride] = await executor.select().from(rides).where(eq(rides.code, input.code)).limit(1);
  const rideType = ride ? await findRideType(ride.rideTypeId, executor) : null;
  const { fromZone, toZone } = ride ?? {};
  const booked = ride && fromZone && toZone && isZoneId(fromZone) && isZoneId(toZone) ? { ...ride, fromZone, toZone } : null;
  const planned = planRideChange(input, booked, rideType, now);
  if (!planned.ok) {
    return planned;
  }
  const { plan } = planned;
  const capacity = checkCapacity(rideType as RideTypeRecord, await overlappingRides(plan, executor, input.code));
  if (!capacity.ok) {
    return capacity;
  }
  // The fare was fixed when the ride was booked, and the trip is the same.
  const fareCents = booked?.fareCents ?? plan.fareCents;
  const next = { ...plan, fareCents };
  return succeed({
    plan: next,
    current: describePlan({ ...next, pickupAt: booked?.pickupAt ?? plan.pickupAt, arrivalAt: booked?.arrivalAt ?? plan.arrivalAt }, rideType as RideTypeRecord),
    next: describePlan(next, rideType as RideTypeRecord),
  });
}

/**
 * Show a ride as it is and as it would be. Changes nothing.
 *
 * @param input - The ride's code and when it is needed now.
 * @param now - The current instant; injectable for tests.
 */
export async function previewChange(
  input: RideChangeInput,
  now: Date = new Date(),
): Promise<Result<{ current: RideQuote; next: RideQuote }> & { instead?: { time: string } }> {
  const planned = await planChange(input, now, getDb());
  if (planned.ok) {
    return succeed({ current: planned.current, next: planned.next });
  }
  if (planned.field !== "time" || input.timeMeans !== "arrive-by") {
    return planned;
  }
  // A vehicle that is free a little earlier still arrives on time, so the page can offer it.
  const [hours = 0, minutes = 0] = input.time.split(":").map(Number);
  for (let at = hours * 60 + minutes - 15; at >= Math.max(0, hours * 60 + minutes - MOST_EARLIER); at -= 15) {
    const time = `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
    if ((await planChange({ ...input, time }, now, getDb())).ok) {
      return { ...planned, instead: { time } };
    }
  }
  return planned;
}

/**
 * Move a ride to another time, with the same lock as a booking.
 *
 * @param input - The ride's code and when it is needed now.
 * @param now - The current instant; injectable for tests.
 */
export async function changeRide(input: RideChangeInput, now: Date = new Date()): Promise<Result<{ next: RideQuote }>> {
  return getDb().transaction(async (tx) => {
    const [ride] = await tx.select({ rideTypeId: rides.rideTypeId }).from(rides).where(eq(rides.code, input.code)).limit(1);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`transport:${ride?.rideTypeId ?? ""}`}))`);
    const planned = await planChange(input, now, tx);
    if (!planned.ok) {
      return planned;
    }
    const { pickupAt, arrivalAt, busyUntil } = planned.plan;
    await tx.update(rides).set({ pickupAt, arrivalAt, busyUntil }).where(eq(rides.code, input.code));
    return succeed({ next: planned.next });
  });
}

/**
 * Erase the name, phone, addresses and note of rides that are over.
 *
 * @param before - Rides that ended before this moment.
 */
export async function erasePersonalDetails(before: Date): Promise<void> {
  await getDb()
    .update(rides)
    .set({ fullName: "", phone: "", pickupAddress: "", dropoffAddress: "", note: "" })
    .where(and(ne(rides.fullName, ""), lt(rides.arrivalAt, before)));
}
