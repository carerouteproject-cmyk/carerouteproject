/** Tests of the guard against booking the same thing twice (CareRoute's browser module). */
import { describe, expect, it } from "vitest";
import { BookingKeeper, isSameBooking } from "../../apps/careroute/public/js/booking-keeper.js";

const ORGANIZER = { role: "pharmacy", title: "1 × Weekly pill organizer, large print", startsAt: "2026-12-28T09:00", code: "PH-AAAAAA", status: "ordered" };
const order = (productId) => ({ entry: { name: "request_order", base: "https://pharmacy.example/", network: "p", ref: "r" }, args: { items: [{ productId, quantity: 1 }] } });

/** A keeper on a page with one order, and the calls that went through. */
function setup({ missing = [], notAsked = [] } = {}) {
  const ran = [];
  const state = { said: 2 };
  const page = {
    plan: [ORGANIZER],
    missing: () => missing,
    isNotAskedFor: (role) => notAsked.includes(role),
    saveStep: () => {},
    connections: { list: () => [{ slot: "pharmacy", connection: { networkUrl: "https://pharmacy.example/p", label: "Pharmacy", siteUrl: "https://pharmacy.example/" } }] },
  };
  const actions = { execute: async (plan) => (ran.push(...plan), plan.map(() => ({ status: "succeeded", result: { ok: true } }))) };
  new BookingKeeper(actions, page, () => {}, () => state.said).watch();
  return { actions, ran, state };
}

describe("a second booking", () => {
  it("of the same product does not start", async () => {
    const { actions, ran } = setup();
    const [receipt] = await actions.execute([order("pill-organizer")]);
    expect(receipt.result).toMatchObject({ ok: false });
    expect(receipt.result.reason).toContain("PH-AAAAAA");
    expect(ran).toHaveLength(0);
  });

  it("goes on once the visitor has spoken after the refusal", async () => {
    const { actions, ran, state } = setup();
    await actions.execute([order("pill-organizer")]);
    await actions.execute([order("pill-organizer")]);
    expect(ran).toHaveLength(0);
    state.said += 1;
    await actions.execute([order("pill-organizer")]);
    expect(ran).toHaveLength(1);
  });

  it("goes on for another product, and for a part still to book", async () => {
    const other = setup();
    await other.actions.execute([order("ibuprofen-200")]);
    expect(other.ran).toHaveLength(1);
    const open = setup({ missing: ["pharmacy"] });
    await open.actions.execute([order("pill-organizer")]);
    expect(open.ran).toHaveLength(1);
  });
});

it("does not book what nobody asked for, until the visitor says yes", async () => {
  const { actions, ran, state } = setup({ notAsked: ["pharmacy"] });
  const [receipt] = await actions.execute([order("ibuprofen-200")]);
  expect(receipt.result.ok).toBe(false);
  expect(ran).toHaveLength(0);
  state.said += 1;
  await actions.execute([order("ibuprofen-200")]);
  expect(ran).toHaveLength(1);
});

it("tells a ride home from the ride there", () => {
  const ride = { title: "Accessible van", startsAt: "2026-12-28T09:30" };
  expect(isSameBooking(ride, { date: "2026-12-28", time: "09:45" })).toBe(true);
  expect(isSameBooking(ride, { date: "2026-12-28", time: "12:00" })).toBe(false);
});
