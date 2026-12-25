/** Tests of the rules that keep an errand's parts in step (CareRoute's browser module). */
import { describe, expect, it } from "vitest";
import { conflictsIn, localTime, repairsFor } from "../../apps/careroute/public/js/errand-rules.js";

const step = (id, kind, startsAt, endsAt, more = {}) => ({ id, kind, title: id, startsAt, endsAt, status: "booked", ...more });
/** Tuesday, December 29: the visit was at 10:00 and is now at 14:00. */
const VISIT = step("visit", "appointment", "2026-12-29T14:00", "2026-12-29T14:30");
const THERE = step("van", "ride", "2026-12-29T09:15", "2026-12-29T09:33");
const HOME = step("van-home", "ride", "2026-12-29T10:45", "2026-12-29T11:03");
const MOVED = { stepId: "visit", oldStart: "2026-12-29T10:00", oldEnd: "2026-12-29T10:30" };

describe("repairsFor", () => {
  it("moves the ride there to arrive 15 minutes before the new time", () => {
    expect(repairsFor([VISIT, THERE], MOVED)).toMatchObject([{ stepId: "van", change: { date: "2026-12-29", time: "13:45", timeMeans: "arrive-by" } }]);
  });

  it("moves the ride home by as long as the visit moved", () => {
    expect(repairsFor([VISIT, HOME], MOVED)).toMatchObject([{ stepId: "van-home", change: { time: "14:45", timeMeans: "pickup" } }]);
  });

  it("moves a delivery that now comes while the visitor is out", () => {
    const delivery = step("pills", "delivery", "2026-12-29T15:00", "2026-12-29T18:00", { status: "ordered" });
    expect(repairsFor([VISIT, delivery], MOVED)).toMatchObject([{ stepId: "pills", change: { date: "2026-12-29", deliveryWindow: "morning" } }]);
  });

  it("skips Sunday when Saturday has no free window", () => {
    const visit = step("visit", "appointment", "2026-12-26T10:00", "2026-12-26T17:00");
    const delivery = step("pills", "delivery", "2026-12-26T12:00", "2026-12-26T15:00", { status: "ordered" });
    expect(repairsFor([visit, delivery], { ...MOVED, oldStart: "2026-12-25T10:00", oldEnd: "2026-12-25T17:00" })[0].change.date).toBe("2026-12-28");
  });

  it("leaves what still fits, what is cancelled and what is on another day", () => {
    const close = { ...VISIT, startsAt: "2026-12-29T10:15", endsAt: "2026-12-29T10:45" };
    expect(repairsFor([close, THERE], MOVED)).toEqual([]);
    expect(repairsFor([VISIT, { ...THERE, status: "cancelled" }], MOVED)).toEqual([]);
    expect(repairsFor([VISIT, step("other", "ride", "2026-12-30T09:15", "2026-12-30T09:33")], MOVED)).toEqual([]);
  });
});

describe("conflictsIn", () => {
  it("finds a late ride and a delivery with nobody home", () => {
    const late = step("van", "ride", "2026-12-29T14:00", "2026-12-29T14:18");
    expect(conflictsIn([{ ...VISIT, startsAt: "2026-12-29T14:05" }, late])).toHaveLength(1);
    expect(conflictsIn([VISIT, step("pills", "delivery", "2026-12-29T12:00", "2026-12-29T15:00")])).toHaveLength(1);
  });

  it("finds two visits at once, and nothing in an errand that fits", () => {
    expect(conflictsIn([VISIT, step("eyes", "appointment", "2026-12-29T14:15", "2026-12-29T14:45")])).toHaveLength(1);
    expect(conflictsIn([VISIT, step("van", "ride", "2026-12-29T13:15", "2026-12-29T13:33"), step("pills", "delivery", "2026-12-29T09:00", "2026-12-29T12:00")])).toEqual([]);
  });
});

describe("localTime", () => {
  it("reads a moment in the service's zone, in winter and in summer", () => {
    expect(localTime("2026-12-29T19:00:00Z", "America/New_York")).toBe("2026-12-29T14:00");
    expect(localTime("2026-07-01T04:00:00Z", "America/New_York")).toBe("2026-07-01T00:00");
  });
});
