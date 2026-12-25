import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_ANSWER_TOKENS, fundedCompletion, highestCost, type FundedModelOptions } from "./funded-model";

const OPTIONS: FundedModelOptions = {
  key: "site-secret",
  upstream: "https://provider.example/v1",
  model: "small-model",
  dailyDollars: 1,
  dailyDollarsPerVisitor: 0.0027,
  count: async () => null,
};

let visitor = 0;
/** A request from this site's page, from a new address unless one is given. */
const ask = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://careroute.example/api/model/v1/chat/completions", {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin", "x-real-ip": `10.0.0.${visitor++}`, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const HELLO = { model: "expensive-model", messages: [{ role: "user", content: "hello" }], max_tokens: 99_999, n: 50 };
const provider = () => vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } }));

afterEach(() => vi.restoreAllMocks());

describe("fundedCompletion", () => {
  it("adds the site's key and sets the model and the length itself", async () => {
    const fetched = provider();
    const answer = await fundedCompletion(ask(HELLO, { authorization: "Bearer visitor-key" }), OPTIONS);
    expect(answer.status).toBe(200);
    const [url, init] = fetched.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://provider.example/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer site-secret");
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ model: "small-model", max_tokens: MAX_ANSWER_TOKENS, stream: true });
    expect(sent.n).toBeUndefined();
  });

  it("turns away other sites, a missing key and what is not a chat, and never calls the provider", async () => {
    const fetched = provider();
    expect((await fundedCompletion(ask(HELLO, { "sec-fetch-site": "cross-site" }), OPTIONS)).status).toBe(403);
    expect((await fundedCompletion(ask(HELLO), { ...OPTIONS, key: undefined })).status).toBe(503);
    expect((await fundedCompletion(ask("not json"), OPTIONS)).status).toBe(400);
    expect((await fundedCompletion(ask("x".repeat(300_001)), OPTIONS)).status).toBe(413);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("stops one visitor at their share, in words the chat can show", async () => {
    provider();
    const same = { "x-real-ip": "10.9.9.9" };
    const statuses = [];
    for (let turn = 0; turn < 7; turn += 1) statuses.push((await fundedCompletion(ask(HELLO, same), OPTIONS)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);
    const refused = await fundedCompletion(ask(HELLO, same), OPTIONS);
    expect(refused.headers.get("content-type")).toContain("text/plain");
    expect(await refused.text()).toContain("your own key");
  });

  it("stops everyone at the day's total, counted across servers", async () => {
    const fetched = provider();
    const count = async (limit: string) => (limit === "model-cost-everyone" ? 1_000_001 : 1);
    expect((await fundedCompletion(ask(HELLO), { ...OPTIONS, count })).status).toBe(429);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("never counts less than Otari charges", () => {
    // Real calls: a short one cost 18 millionths of a dollar; Chinese has about a token a character.
    expect(highestCost(JSON.stringify(HELLO))).toBeGreaterThan(18);
    expect(highestCost("药".repeat(10_000))).toBeGreaterThanOrEqual(900);
    // An errand's request of about 45,000 characters: a dollar pays for more than 500 of them.
    expect(highestCost("a".repeat(45_000))).toBeLessThan(2_000);
  });

  it("does not show the provider's own error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("account rosa@example.com has no credit", { status: 402 }));
    const answer = await fundedCompletion(ask(HELLO), OPTIONS);
    expect(answer.status).toBe(502);
    expect(await answer.text()).not.toContain("rosa");
  });
});
