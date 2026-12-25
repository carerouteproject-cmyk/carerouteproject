/** The receipt a site signs (server) against the check CareRoute runs (browser). */
import { generateKeyPairSync } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { isGenuine } from "../../apps/careroute/public/js/errand-watch.js";
import { signReceipt } from "../../packages/agent-kit/src/bookings.ts";

const ISSUER = "https://clinic.example";
const FACTS = { code: "CL-TEST22", kind: "appointment", startsAt: new Date("2026-12-29T19:00:00Z"), endsAt: new Date("2026-12-29T19:30:00Z") };
const SAID = { code: FACTS.code, startsAt: FACTS.startsAt.toISOString(), endsAt: FACTS.endsAt.toISOString() };
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const PUBLIC = publicKey.export({ format: "jwk" });

describe("signed receipts", () => {
  let receipt;
  beforeAll(() => {
    process.env.RECEIPT_PRIVATE_JWK = JSON.stringify(privateKey.export({ format: "jwk" }));
    receipt = signReceipt(ISSUER, FACTS);
  });

  it("accepts what the site signed", async () => {
    expect(await isGenuine(receipt, PUBLIC, SAID, ISSUER)).toBe(true);
  });

  it("refuses another time, code, site or key, and a changed character", async () => {
    expect(await isGenuine(receipt, PUBLIC, { ...SAID, startsAt: "2026-12-29T20:00:00.000Z" }, ISSUER)).toBe(false);
    expect(await isGenuine(receipt, PUBLIC, { ...SAID, code: "CL-FAKE22" }, ISSUER)).toBe(false);
    expect(await isGenuine(receipt, PUBLIC, SAID, "https://evil.example")).toBe(false);
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ format: "jwk" });
    expect(await isGenuine(receipt, other, SAID, ISSUER)).toBe(false);
    const [head, body, signature] = receipt.split(".");
    const changed = `${body[0] === "e" ? "f" : "e"}${body.slice(1)}`;
    expect(await isGenuine(`${head}.${changed}.${signature}`, PUBLIC, SAID, ISSUER)).toBe(false);
  });

  it("refuses a missing receipt or key", async () => {
    expect(await isGenuine(null, PUBLIC, SAID, ISSUER)).toBe(false);
    expect(await isGenuine(receipt, null, SAID, ISSUER)).toBe(false);
  });
});
