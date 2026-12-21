import { describe, expect, it } from "vitest";
import { MAX_WRITES, WINDOW_MS, WriteLimiter, isFromOtherSite } from "./write-guard";

/** A booking request with the given headers. */
const post = (headers: Record<string, string>) => new Request("https://clinic.example/api/appointments", { method: "POST", headers });

describe("isFromOtherSite", () => {
  it("lets the site's own page through", () => {
    expect(isFromOtherSite(post({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isFromOtherSite(post({ origin: "https://clinic.example", host: "clinic.example" }))).toBe(false);
  });

  it("turns away other sites, subdomains and frames without an origin", () => {
    expect(isFromOtherSite(post({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isFromOtherSite(post({ "sec-fetch-site": "same-site" }))).toBe(true);
    expect(isFromOtherSite(post({ origin: "https://evil.example", host: "clinic.example" }))).toBe(true);
    expect(isFromOtherSite(post({ origin: "null", host: "clinic.example" }))).toBe(true);
  });
});

describe("WriteLimiter", () => {
  it("stops one address after its share, and only that one", () => {
    const limiter = new WriteLimiter();
    for (let count = 0; count < MAX_WRITES; count += 1) {
      expect(limiter.allow("a", 0)).toBe(true);
    }
    expect(limiter.allow("a", 1)).toBe(false);
    expect(limiter.allow("b", 1)).toBe(true);
  });

  it("lets the address write again after the window", () => {
    const limiter = new WriteLimiter();
    for (let count = 0; count <= MAX_WRITES; count += 1) {
      limiter.allow("a", 0);
    }
    expect(limiter.allow("a", WINDOW_MS + 1)).toBe(true);
  });
});
