/**
 * Tests of the pharmacy rules. Times are in America/New_York; "now" is fixed.
 */
import { describe, expect, it } from "vitest";
import { serviceClock } from "./dates";
import { checkDeliveryCapacity, checkOrder, planOrder, type OrderQuoteInput, type ProductRecord } from "./pharmacy";

/** Fri, Dec 18, 2026, 10:00 AM in Riverbend. */
const NOW = new Date("2026-12-18T15:00:00Z");

const PRODUCTS = new Map<string, ProductRecord>([
  ["paracetamol-500", { id: "paracetamol-500", name: "Paracetamol 500 mg", requiresPrescription: false, priceCents: 450, stock: 10 }],
  ["atorvastatin-20", { id: "atorvastatin-20", name: "Atorvastatin 20 mg", requiresPrescription: true, priceCents: 1890, stock: 2 }],
]);

const PICKUP: OrderQuoteInput = { items: [{ productId: "paracetamol-500", quantity: 2 }], fulfillment: "pickup", date: "2026-12-18" };

describe("planOrder", () => {
  it("prices a pickup and has it ready in an hour", () => {
    const result = planOrder(PICKUP, PRODUCTS, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plan.totalCents).toBe(900);
      expect(result.plan.feeCents).toBe(0);
      expect(serviceClock(result.plan.readyAt)).toBe("11:00");
      expect(result.plan.needsPrescriptionCheck).toBe(false);
    }
  });

  it("charges delivery below the free threshold and flags prescriptions", () => {
    const result = planOrder(
      { items: [{ productId: "atorvastatin-20", quantity: 1 }], fulfillment: "delivery", date: "2026-12-19", deliveryZone: "lakeshore", deliveryWindow: "morning" },
      PRODUCTS,
      NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.plan.feeCents).toBe(499);
      expect(result.plan.totalCents).toBe(1890 + 499);
      expect(result.plan.needsPrescriptionCheck).toBe(true);
    }
  });

  it("merges repeated products before checking stock", () => {
    const twice = { ...PICKUP, items: [{ productId: "atorvastatin-20", quantity: 2 }, { productId: "atorvastatin-20", quantity: 1 }] };
    expect(planOrder(twice, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "items" });
  });

  it("refuses unknown products, Sundays, past dates and late pickups", () => {
    expect(planOrder({ ...PICKUP, items: [{ productId: "nope", quantity: 1 }] }, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "items" });
    expect(planOrder({ ...PICKUP, date: "2026-12-20" }, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "date" });
    expect(planOrder({ ...PICKUP, date: "2026-12-17" }, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "date" });
    const evening = new Date("2026-12-19T00:30:00Z"); // 7:30 PM on Dec 18
    expect(planOrder(PICKUP, PRODUCTS, evening)).toMatchObject({ ok: false, field: "date" });
  });

  it("needs a zone and a window that starts late enough for delivery", () => {
    const delivery: OrderQuoteInput = { ...PICKUP, fulfillment: "delivery", date: "2026-12-18" };
    expect(planOrder(delivery, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "deliveryZone" });
    expect(planOrder({ ...delivery, deliveryZone: "eastgate" }, PRODUCTS, NOW)).toMatchObject({ ok: false, field: "deliveryWindow" });
    expect(planOrder({ ...delivery, deliveryZone: "eastgate", deliveryWindow: "morning" }, PRODUCTS, NOW)).toMatchObject({
      ok: false,
      field: "deliveryWindow",
    });
    expect(planOrder({ ...delivery, deliveryZone: "eastgate", deliveryWindow: "afternoon" }, PRODUCTS, NOW).ok).toBe(true);
  });
});

describe("checkDeliveryCapacity and checkOrder", () => {
  it("refuses a full window", () => {
    const planned = planOrder({ ...PICKUP, fulfillment: "delivery", date: "2026-12-19", deliveryZone: "eastgate", deliveryWindow: "midday" }, PRODUCTS, NOW);
    expect(planned.ok).toBe(true);
    if (planned.ok) {
      expect(checkDeliveryCapacity(planned.plan, 2).ok).toBe(true);
      expect(checkDeliveryCapacity(planned.plan, 3)).toMatchObject({ ok: false, field: "deliveryWindow" });
    }
  });

  it("needs an address only for delivery", () => {
    const details = { fullName: "Ana Ruiz", phone: "555 0199 22", address: "", note: "" };
    expect(checkOrder({ ...PICKUP, ...details }, PRODUCTS, NOW).ok).toBe(true);
    expect(
      checkOrder({ ...PICKUP, ...details, fulfillment: "delivery", date: "2026-12-19", deliveryZone: "eastgate", deliveryWindow: "midday" }, PRODUCTS, NOW),
    ).toMatchObject({ ok: false, field: "address" });
  });
});
