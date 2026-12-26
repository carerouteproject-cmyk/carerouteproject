/** Tests of the rules that keep an errand's parts in step (CareRoute's browser module). */
import { describe, expect, it } from "vitest";
import { conflictsIn, linkRides, localTime, repairsFor } from "../../apps/careroute/public/js/errand-rules.js";

const step = (id, kind, startsAt, endsAt, more = {}) => ({ id, kind, title: id, startsAt, endsAt, status: "booked", ...more });
/** Tuesday, December 29: the visit is at 10:00, and the clinic moves it to 14:00. */
const VISIT = step("visit", "appointment", "2026-12-29T10:00", "2026-12-29T10:30");
const THERE = step("van", "ride", "2026-12-29T09:15", "2026-12-29T09:33");
const HOME = step("van-home", "ride", "2026-12-29T10:45", "2026-12-29T11:03");
const PILLS = step("pills", "delivery", "2026-12-29T15:00", "2026-12-29T18:00", { status: "ordered" });

/** The plan after a step got other times, as CarePage.learnBooking keeps it. */
const move = (plan, id, startsAt, endsAt) => linkRides(linkRides(plan).map((item) => (item.id === id ? { ...item, startsAt, endsAt } : item)), id);
const moveVisit = (plan) => move(plan, "visit", "2026-12-29T14:00", "2026-12-29T14:30");

describe("repairsFor", () => {
  it("moves the ride there to arrive 15 minutes before the new time", () => {
    expect(repairsFor(moveVisit([VISIT, THERE]))).toMatchObject([{ stepId: "van", change: { date: "2026-12-29", time: "13:45", timeMeans: "arrive-by" } }]);
  });

  it("moves the ride home by as long as the visit moved", () => {
    expect(repairsFor(moveVisit([VISIT, HOME]))).toMatchObject([{ stepId: "van-home", change: { time: "14:45", timeMeans: "pickup" } }]);
  });

  it("moves a delivery that now comes while the visitor is out", () => {
    expect(repairsFor(moveVisit([VISIT, PILLS]))).toMatchObject([{ stepId: "pills", change: { date: "2026-12-29", deliveryWindow: "morning" } }]);
  });

  it("never offers a delivery window that already started", () => {
    // The delivery ends at 18:00 there; now it is 10:00 on the same day.
    const over = Date.parse("2026-12-29T23:00:00Z");
    const plan = moveVisit([VISIT, { ...PILLS, over }]);
    expect(repairsFor(plan, over - 8 * 3_600_000)[0].change).toEqual({ date: "2026-12-30", deliveryWindow: "morning" });
  });

  it("still offers it after a reload, a second move and a move to another day", () => {
    const once = JSON.parse(JSON.stringify(moveVisit([VISIT, THERE])));
    expect(repairsFor(once)).toHaveLength(1);
    const twice = move(once, "visit", "2026-12-31T16:00", "2026-12-31T16:30");
    expect(repairsFor(twice)).toMatchObject([{ change: { date: "2026-12-31", time: "15:45" } }]);
  });

  it("is settled once the ride has the new time", () => {
    expect(repairsFor(move(moveVisit([VISIT, THERE]), "van", "2026-12-29T13:25", "2026-12-29T13:43"))).toEqual([]);
  });

  it("keeps each ride with its own appointment on a day with two", () => {
    const eyes = step("eyes", "appointment", "2026-12-29T12:00", "2026-12-29T12:30");
    const second = step("van-2", "ride", "2026-12-29T11:20", "2026-12-29T11:45");
    const repairs = repairsFor(move([VISIT, THERE, eyes, second], "eyes", "2026-12-29T16:00", "2026-12-29T16:30"));
    expect(repairs.map(({ stepId }) => stepId)).toEqual(["van-2"]);
  });

  it("leaves what still fits, what is cancelled and what belongs to no visit", () => {
    expect(repairsFor(move([VISIT, THERE], "visit", "2026-12-29T10:15", "2026-12-29T10:45"))).toEqual([]);
    expect(repairsFor(moveVisit([VISIT, { ...THERE, status: "cancelled" }]))).toEqual([]);
    expect(repairsFor(moveVisit([VISIT, step("other", "ride", "2026-12-30T09:15", "2026-12-30T09:33")]))).toEqual([]);
  });
});

describe("conflictsIn", () => {
  it("names every repair as a conflict", () => {
    const plan = moveVisit([VISIT, THERE, HOME, PILLS]);
    expect(repairsFor(plan)).toHaveLength(3);
    expect(conflictsIn(plan)).toEqual(repairsFor(plan).map(({ conflict }) => conflict));
  });

  it("finds a ride booked too late, two visits at once, and nothing in an errand that fits", () => {
    expect(conflictsIn([VISIT, step("late", "ride", "2026-12-29T09:55", "2026-12-29T10:13")])).toHaveLength(1);
    expect(conflictsIn([VISIT, step("eyes", "appointment", "2026-12-29T10:15", "2026-12-29T10:45")])).toHaveLength(1);
    expect(conflictsIn([VISIT, THERE, HOME, PILLS])).toEqual([]);
  });
});

describe("localTime", () => {
  it("reads a moment in the service's zone, in winter and in summer", () => {
    expect(localTime("2026-12-29T19:00:00Z", "America/New_York")).toBe("2026-12-29T14:00");
    expect(localTime("2026-07-01T04:00:00Z", "America/New_York")).toBe("2026-07-01T00:00");
  });
});
