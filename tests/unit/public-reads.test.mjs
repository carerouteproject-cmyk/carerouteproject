/** Tests of the questions CareRoute answers for any other agent site. */
import { describe, expect, it } from "vitest";
import { registerActions, timesFit } from "../../apps/careroute/public/bridge/bridge-actions.js";

const VISIT = { visitStart: "2027-01-05T14:30" };

describe("check_times_fit", () => {
  it("accepts times that fit", () => {
    expect(timesFit({ ...VISIT, rideArrives: "2027-01-05T14:15", deliveryStart: "2027-01-05T09:00", deliveryEnd: "2027-01-05T12:00" })).toMatchObject({ ok: true, fits: true, conflicts: [] });
  });

  it("finds a late ride and a delivery while the visitor is out, and what would fit", () => {
    const answer = timesFit({ ...VISIT, rideArrives: "2027-01-05T14:45", deliveryStart: "2027-01-05T12:00", deliveryEnd: "2027-01-05T15:00" });
    expect(answer.fits).toBe(false);
    expect(answer.conflicts).toHaveLength(2);
    expect(answer).toMatchObject({ rideShouldArriveBy: "2027-01-05T14:15", notHomeFrom: "2027-01-05T13:30", notHomeUntil: "2027-01-05T16:00" });
  });

  it("refuses what is not a time, half a window and an end before its start", () => {
    expect(timesFit({ visitStart: "tomorrow at ten!" })).toMatchObject({ ok: false, field: "visitStart" });
    expect(timesFit({ ...VISIT, deliveryStart: "2027-01-05T12:00" })).toMatchObject({ ok: false, field: "deliveryEnd" });
    expect(timesFit({ ...VISIT, visitEnd: "2027-01-05T14:00" })).toMatchObject({ ok: false, field: "visitEnd" });
  });
});

it("shares only reads", () => {
  const shared = [];
  registerActions({ register: (action) => shared.push(action) });
  expect(shared.map(({ name, effect }) => [name, effect])).toEqual([["get_careroute_info", "read"], ["check_times_fit", "read"]]);
});
