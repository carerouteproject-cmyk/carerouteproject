/** Tests of what the visitor asked for against what a service booked (CareRoute's browser modules). */
import { describe, expect, it, vi } from "vitest";
import { learnWants, leftBehind, missingParts, partsCalledDone, wantsIn } from "../../apps/careroute/public/js/errand-needs.js";

vi.stubGlobal("location", { origin: "http://careroute.localhost:3000", host: "careroute.localhost:3000" });
const { isUnconfirmedClaim } = await import("../../apps/careroute/public/js/booking-check.js");

const DEMO = "I live in Lakeshore. I need a cardiology appointment next week, a wheelchair van to get there, and my blood pressure monitor delivered.";
const ALL = ["health_care", "transport", "pharmacy"];
const NOW = 1_800_000_000_000;
const booked = (role, savedAt = NOW + 1) => ({ role, code: "XX-123456", status: "booked", savedAt });

describe("wantsIn", () => {
  it("reads the parts of a request", () => {
    expect(wantsIn(DEMO).add).toEqual(ALL);
    expect(wantsIn("Book me a physio visit and have my pills delivered").add).toEqual(["health_care", "pharmacy"]);
  });

  it("does not take a destination, a question or something the visitor has for a request", () => {
    expect(wantsIn("I need a ride to my cardiology appointment on Monday").add).toEqual(["transport"]);
    expect(wantsIn("I have an appointment on Tuesday, I need a van").add).toEqual(["transport"]);
    expect(wantsIn("I need a driver who walks me to the door").add).toEqual(["transport"]);
    expect(wantsIn("I need a standard car to take me there").add).toEqual(["transport"]);
    expect(wantsIn("I need a doctor for my heart. My daughter drives me.").add).toEqual(["health_care"]);
    expect(wantsIn("Is my ride booked?").add).toEqual([]);
    expect(wantsIn("What time does the pharmacy open?").add).toEqual([]);
    expect(wantsIn("Yes, book it").add).toEqual([]);
  });

  it("hears what is taken back", () => {
    expect(wantsIn("Book the doctor but no van")).toMatchObject({ add: ["health_care"], drop: ["transport"] });
  });
});

describe("missingParts", () => {
  it("crosses a part off only when its service booked it after the request", () => {
    const wants = learnWants([], DEMO, [], NOW);
    expect(missingParts(wants, [], NOW)).toEqual(ALL);
    expect(missingParts(wants, [booked("health_care"), booked("transport", NOW - 5)], NOW)).toEqual(["transport", "pharmacy"]);
    expect(missingParts(wants, ALL.map((role) => booked(role)), NOW)).toEqual([]);
  });

  it("asks for nothing new about bookings the visitor already has", () => {
    const plan = [booked("health_care", NOW - 5), booked("transport", NOW - 5)];
    expect(learnWants([], "I need to check that my appointment and my ride are fine", plan, NOW)).toEqual([]);
  });

  it("forgets a part that is not needed, and an old request", () => {
    const wants = learnWants([], DEMO, [], NOW);
    expect(missingParts(learnWants(wants, "Skip the van", [], NOW), [], NOW)).toEqual(["health_care", "pharmacy"]);
    expect(missingParts(wants, [], NOW + 86_400_000)).toEqual([]);
  });
});

describe("leftBehind", () => {
  it("catches the van the assistant skipped", () => {
    expect(leftBehind("Locked in — now the delivery. What is your neighborhood?", ["transport", "pharmacy"], ["health_care"], false)).toEqual(["transport"]);
    expect(leftBehind("Your van is all set!", ["transport"], ["health_care"], false)).toEqual(["transport"]);
    expect(leftBehind("Everything is booked. Have a good day!", ["transport"], ["health_care", "pharmacy"], false)).toEqual(["transport"]);
  });

  it("stays quiet while the errand goes on", () => {
    expect(leftBehind("Your appointment is booked. Shall I book the van to arrive by 8:45?", ["transport", "pharmacy"], ["health_care"], false)).toEqual([]);
    expect(leftBehind("Which time suits you?", ALL, [], true)).toEqual([]);
    expect(leftBehind("Hello, tell me your neighborhood.", ALL, [], false)).toEqual([]);
  });
});

describe("isUnconfirmedClaim", () => {
  const seen = new Set(["CL-ABC123"]);
  it("flags every way of saying a part is done when no service booked it", () => {
    for (const text of ["Your van is confirmed for 8:45.", "I've arranged your ride.", "Your wheelchair van is locked in.", "The delivery is scheduled.", "Your ride is all set."]) {
      expect(isUnconfirmedClaim(text, seen, ["health_care"]), text).toBe(true);
    }
    expect(isUnconfirmedClaim("Booked! Your code is VR-6XKQ9.", seen, [])).toBe(true);
    expect(isUnconfirmedClaim("It is booked.", new Set(), [])).toBe(true);
  });

  it("believes a real booking, and does not mind plans or offers", () => {
    expect(isUnconfirmedClaim("Your appointment is booked, code CL-ABC123.", seen, ["health_care"])).toBe(false);
    expect(isUnconfirmedClaim("Your appointment is confirmed.", seen, ["health_care"])).toBe(false);
    for (const text of ["Once your van is booked I will tell you.", "Your van is not booked yet.", "Shall I get the van booked?", "I've confirmed the van is available at 8:45."]) {
      expect(isUnconfirmedClaim(text, seen, ["health_care"]), text).toBe(false);
    }
    expect(partsCalledDone("The van to your appointment is booked.")).toEqual(["transport"]);
  });
});
