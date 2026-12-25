/**
 * Tests of the clinic's rules. Times are in America/New_York; "now" is fixed.
 */
import { describe, expect, it } from "vitest";
import { checkBooking, checkMove, checkSlotBookable, checkSlotSearch, type BookingInput, type SlotRecord } from "./clinic";

/** Fri, Dec 18, 2026, 10:00 AM in Riverbend. */
const NOW = new Date("2026-12-18T15:00:00Z");

const SLOT: SlotRecord = {
  id: "7b0f1c1e-0000-4000-8000-000000000001",
  doctorId: "dr-amara-okafor",
  startsAt: new Date("2026-12-22T15:00:00Z"),
  durationMinutes: 30,
  isBooked: false,
};

const BOOKING: BookingInput = { slotId: SLOT.id, fullName: "  Rosa   Demo ", phone: "+1 555 0100 1234", accessNeeds: ["companion", "wheelchair"], note: " " };

describe("checkSlotSearch", () => {
  const search = { specialtyId: "cardiology", fromDate: "2026-12-21", toDate: "2026-12-25" };

  it("accepts a search inside the calendar", () => {
    expect(checkSlotSearch(search, NOW).ok).toBe(true);
  });

  it.each([
    ["no specialty or doctor", { specialtyId: undefined }, "specialtyId"],
    ["an impossible date", { fromDate: "2026-02-30" }, "fromDate"],
    ["an end before the start", { toDate: "2026-12-20" }, "toDate"],
    ["a day in the past", { fromDate: "2026-12-10" }, "fromDate"],
    ["a day beyond the calendar", { fromDate: "2027-03-01", toDate: "2027-03-02" }, "fromDate"],
    ["more than two weeks", { toDate: "2027-01-10" }, "toDate"],
  ])("refuses %s", (_, change, field) => {
    expect(checkSlotSearch({ ...search, ...change }, NOW)).toMatchObject({ ok: false, field });
  });
});

describe("checkBooking", () => {
  it("tidies the name and keeps the access needs in a stable order", () => {
    const result = checkBooking(BOOKING, SLOT, NOW);
    expect(result).toMatchObject({ ok: true, booking: { fullName: "Rosa Demo", accessNeeds: ["wheelchair", "companion"], note: "" } });
  });

  it("refuses a missing name or phone", () => {
    expect(checkBooking({ ...BOOKING, fullName: "" }, SLOT, NOW)).toMatchObject({ ok: false, field: "fullName" });
    expect(checkBooking({ ...BOOKING, phone: "call me" }, SLOT, NOW)).toMatchObject({ ok: false, field: "phone" });
  });
});

describe("checkSlotBookable", () => {
  it("refuses an unknown, taken or too early time", () => {
    expect(checkSlotBookable(null, NOW).ok).toBe(false);
    expect(checkSlotBookable({ ...SLOT, isBooked: true }, NOW).ok).toBe(false);
    expect(checkSlotBookable({ ...SLOT, startsAt: new Date("2026-12-18T16:00:00Z") }, NOW).ok).toBe(false);
  });
});

describe("checkMove", () => {
  const current = { ...SLOT, isBooked: true };
  const next = { ...SLOT, id: "7b0f1c1e-0000-4000-8000-000000000002", startsAt: new Date("2026-12-22T18:00:00Z") };

  it("moves to a free time with the same doctor", () => {
    expect(checkMove(current, next, NOW)).toMatchObject({ ok: true, slot: { id: next.id } });
  });

  it("refuses an unknown code, the same time, another doctor, a taken time and a past appointment", () => {
    expect(checkMove(null, next, NOW)).toMatchObject({ ok: false, field: "code" });
    expect(checkMove(current, current, NOW).ok).toBe(false);
    expect(checkMove(current, { ...next, doctorId: "dr-hana-sato" }, NOW).ok).toBe(false);
    expect(checkMove(current, { ...next, isBooked: true }, NOW).ok).toBe(false);
    expect(checkMove({ ...current, startsAt: new Date("2026-12-18T14:00:00Z") }, next, NOW).ok).toBe(false);
  });
});
