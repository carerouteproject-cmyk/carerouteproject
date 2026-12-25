/**
 * Tests of the ride rules. Times are in America/New_York; "now" is fixed.
 */
import { describe, expect, it } from "vitest";
import { serviceClock } from "./dates";
import { checkCapacity, checkRideBooking, planRide, planRideChange, type RideQuoteInput, type RideTypeRecord } from "./transport";

/** Fri, Dec 18, 2026, 10:00 AM in Riverbend (UTC-5 in December). */
const NOW = new Date("2026-12-18T15:00:00Z");

const VAN: RideTypeRecord = {
  id: "accessible-van",
  name: "Accessible van",
  wheelchairAccessible: true,
  maxPassengers: 2,
  fleetSize: 2,
  baseFareCents: 900,
  perMinuteCents: 60,
};

const REQUEST: RideQuoteInput = {
  rideTypeId: "accessible-van",
  fromZone: "lakeshore",
  toZone: "downtown",
  date: "2026-12-21",
  time: "09:00",
  timeMeans: "pickup",
  passengers: 1,
};

describe("planRide", () => {
  it("prices a pickup ride from the zone travel time", () => {
    const result = planRide(REQUEST, VAN, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plan.travelMinutes).toBe(18);
      expect(result.plan.fareCents).toBe(900 + 60 * 18);
      expect(serviceClock(result.plan.pickupAt)).toBe("09:00");
      expect(serviceClock(result.plan.arrivalAt)).toBe("09:18");
    }
  });

  it("works back from an arrive-by time with a margin, on the 15-minute grid", () => {
    const result = planRide({ ...REQUEST, time: "10:00", timeMeans: "arrive-by" }, VAN, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      // 10:00 minus 18 minutes of travel and a 10-minute margin is 9:32, rounded down to 9:30.
      expect(serviceClock(result.plan.pickupAt)).toBe("09:30");
    }
  });

  it("refuses pickups off the grid, outside service hours or too soon", () => {
    expect(planRide({ ...REQUEST, time: "09:10" }, VAN, NOW)).toMatchObject({ ok: false, field: "time" });
    expect(planRide({ ...REQUEST, time: "06:45" }, VAN, NOW)).toMatchObject({ ok: false, field: "time" });
    expect(planRide({ ...REQUEST, date: "2026-12-18", time: "10:30" }, VAN, NOW)).toMatchObject({ ok: false, field: "time" });
  });

  it("refuses unknown ride types, bad dates and too many passengers", () => {
    expect(planRide(REQUEST, null, NOW)).toMatchObject({ ok: false, field: "rideTypeId" });
    expect(planRide({ ...REQUEST, date: "2026-02-30" }, VAN, NOW)).toMatchObject({ ok: false, field: "date" });
    expect(planRide({ ...REQUEST, date: "2027-03-01" }, VAN, NOW)).toMatchObject({ ok: false, field: "date" });
    expect(planRide({ ...REQUEST, passengers: 3 }, VAN, NOW)).toMatchObject({ ok: false, field: "passengers" });
  });
});

describe("checkCapacity", () => {
  it("refuses when every vehicle of the type is busy", () => {
    expect(checkCapacity(VAN, 1).ok).toBe(true);
    expect(checkCapacity(VAN, 2)).toMatchObject({ ok: false, field: "time" });
  });
});

describe("checkRideBooking", () => {
  const booking = {
    ...REQUEST,
    pickupAddress: "  14  Willow Lane ",
    dropoffAddress: "120 Harbor Avenue",
    fullName: " Ana   Ruiz ",
    phone: "555 0199 22",
    assistance: ["bags" as const, "door-to-door" as const],
    note: "",
  };

  it("normalizes the visitor's details", () => {
    const result = checkRideBooking(booking, VAN, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.booking.pickupAddress).toBe("14 Willow Lane");
      expect(result.booking.fullName).toBe("Ana Ruiz");
      expect(result.booking.assistance).toEqual(["door-to-door", "bags"]);
    }
  });

  it("names the field it refuses", () => {
    expect(checkRideBooking({ ...booking, pickupAddress: "x" }, VAN, NOW)).toMatchObject({ ok: false, field: "pickupAddress" });
    expect(checkRideBooking({ ...booking, fullName: " " }, VAN, NOW)).toMatchObject({ ok: false, field: "fullName" });
    expect(checkRideBooking({ ...booking, phone: "12" }, VAN, NOW)).toMatchObject({ ok: false, field: "phone" });
  });
});

describe("planRideChange", () => {
  const ride = { fromZone: "lakeshore", toZone: "downtown", passengers: 1, pickupAt: new Date("2026-12-21T14:00:00Z") } as const;
  const change = { code: "RR-TEST22", date: "2026-12-21", time: "13:45", timeMeans: "arrive-by" } as const;

  it("keeps the trip and moves its times", () => {
    const result = planRideChange(change, ride, VAN, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(serviceClock(result.plan.pickupAt)).toBe("13:15");
      expect(result.plan.fareCents).toBe(900 + 60 * 18);
    }
  });

  it("refuses an unknown code, a ride under way and a time outside the service's hours", () => {
    expect(planRideChange(change, null, VAN, NOW)).toMatchObject({ ok: false, field: "code" });
    expect(planRideChange(change, { ...ride, pickupAt: new Date("2026-12-18T14:00:00Z") }, VAN, NOW).ok).toBe(false);
    expect(planRideChange({ ...change, time: "05:00" }, ride, VAN, NOW)).toMatchObject({ ok: false, field: "time" });
  });
});
