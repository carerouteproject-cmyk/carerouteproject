/**
 * The model a site pays for, so a visitor can chat with no AI key and no account.
 *
 * The agents still run in the visitor's browser: this only passes their model requests to
 * the provider with the site's own key, which never leaves the server. Because anyone can
 * call the address, it takes one model, short answers and a limited amount a day, for each
 * visitor and for everyone together. The key itself also has a spending limit at the
 * provider, which is the last wall.
 *
 * Nothing of a chat is stored or logged: only how much was used, under a keyed hash.
 */
import { z } from "zod";
import { addressOf, isFromOtherSite } from "./write-guard";

/** The largest request accepted, in characters. A long errand's is about 90,000. */
const MAX_REQUEST_LENGTH = 300_000;

/** The longest answer the model may write, in tokens. */
export const MAX_ANSWER_TOKENS = 1_500;

/** One day, in seconds. */
const DAY = 86_400;

/** The model in every site's .hocon. */
const MODEL = "alibaba/qwen3.8-flash";

/**
 * That model's price at Otari, in dollars per million tokens, which is also millionths of a
 * dollar per token (December 25, 2026). Change it with MODEL.
 */
const PRICE = { input: 0.09, output: 0.28 };

/** Millionths of a dollar in a dollar: costs are counted in whole ones. */
const DOLLAR = 1_000_000;

/**
 * The most a request can cost, in millionths of a dollar: every three bytes as a token (real
 * text has fewer) and the longest answer. So the day's real bill stays under the limit.
 *
 * @param text - The request's body.
 */
export function highestCost(text: string): number {
  return Math.ceil((Buffer.byteLength(text) / 3) * PRICE.input + MAX_ANSWER_TOKENS * PRICE.output);
}

/** A setting in dollars, or its default. A whole errand counts as about $0.08. */
const amount = (value: string | undefined, fallback: number) => (Number(value) > 0 ? Number(value) : fallback);

/**
 * Answer with this deployment's settings. Every site uses the same key, database and
 * counters, so the day's limits are one for all of them together.
 *
 * @param request - The page's request.
 * @param count - countInWindow from @careroute/db.
 */
export function siteFundedCompletion(request: Request, count: FundedModelOptions["count"]): Promise<Response> {
  return fundedCompletion(request, {
    key: process.env.FUNDED_MODEL_KEY,
    upstream: process.env.FUNDED_MODEL_URL ?? "https://api.otari.ai/api/v1",
    model: MODEL,
    dailyDollars: amount(process.env.FUNDED_DAILY_DOLLARS, 1),
    dailyDollarsPerVisitor: amount(process.env.FUNDED_DAILY_DOLLARS_PER_VISITOR, 0.3),
    count,
  });
}

/** How the site pays. */
export interface FundedModelOptions {
  /** The provider's key, from a server secret. Missing: the address answers 503. */
  key: string | undefined;
  /** The provider's OpenAI-compatible API. */
  upstream: string;
  /** The only model it runs: the one in the network file. */
  model: string;
  /** Dollars a day for everyone together, on every site, and for one address. */
  dailyDollars: number;
  dailyDollarsPerVisitor: number;
  /** Adds to a counter and returns its total, or null (countInWindow in @careroute/db). */
  count: (limit: string, who: string, windowSeconds: number, amount: number) => Promise<number | null>;
}

/** The parts of a model request that are passed on. Anything else is dropped. */
const requestSchema = z.object({
  model: z.string().max(120).optional(),
  messages: z.array(z.record(z.string(), z.unknown())).min(1).max(400),
  tools: z.array(z.record(z.string(), z.unknown())).max(64).optional(),
  tool_choice: z.unknown().optional(),
  temperature: z.number().optional(),
});

/** Plain text, which the runtime shows to the visitor as it is. */
function tell(status: number, text: string): Response {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

const USE_YOUR_OWN = "You can go on with your own key in AI model settings.";

/** What this server instance counted, for when the shared counter is not there. */
const ownCounts = new Map<string, number>();

/** Add to this instance's own count for the day. */
function countHere(name: string, amount: number): number {
  const today = Math.floor(Date.now() / (DAY * 1000));
  const key = `${today}:${name}`;
  if (!ownCounts.has(key) && ownCounts.size > 5_000) {
    ownCounts.clear();
  }
  const total = (ownCounts.get(key) ?? 0) + amount;
  ownCounts.set(key, total);
  return total;
}

/**
 * Answer POST /chat/completions.
 *
 * @param request - The page's request.
 * @param options - How the site pays.
 */
export async function fundedCompletion(request: Request, options: FundedModelOptions): Promise<Response> {
  if (!options.key) {
    return tell(503, `This site's free AI is not available now. ${USE_YOUR_OWN}`);
  }
  if (isFromOtherSite(request)) {
    return tell(403, "This model only answers this site's own page.");
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_LENGTH) {
    return tell(413, "This chat is too long for the free AI. Start a new chat to go on.");
  }
  const text = await request.text();
  if (text.length > MAX_REQUEST_LENGTH) {
    return tell(413, "This chat is too long for the free AI. Start a new chat to go on.");
  }
  let body: z.infer<typeof requestSchema>;
  try {
    body = requestSchema.parse(JSON.parse(text));
  } catch {
    return tell(400, "That is not a chat request.");
  }
  // Counted before it is spent.
  const cost = highestCost(text);
  const address = addressOf(request);
  const visitor = Math.max(countHere(`visitor:${address}`, cost), (await options.count("model-cost-visitor", address, DAY, cost)) ?? 0);
  if (visitor > options.dailyDollarsPerVisitor * DOLLAR) {
    return tell(429, `You have used today's free AI on this site. It is back tomorrow. ${USE_YOUR_OWN}`);
  }
  const everyone = Math.max(countHere("everyone", cost), (await options.count("model-cost-everyone", "all", DAY, cost)) ?? 0);
  if (everyone > options.dailyDollars * DOLLAR) {
    return tell(429, `Today's free AI on this site is used up. It is back tomorrow. ${USE_YOUR_OWN}`);
  }
  let answer: Response;
  try {
    answer = await fetch(`${options.upstream}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${options.key}` },
      body: JSON.stringify({ ...body, model: options.model, stream: true, max_tokens: MAX_ANSWER_TOKENS }),
      signal: request.signal,
    });
  } catch {
    return tell(502, `The free AI did not answer. Please try again. ${USE_YOUR_OWN}`);
  }
  if (!answer.ok || !answer.body) {
    // The provider's words may name the account, so only the status is kept.
    console.error(`The model provider answered ${answer.status}.`);
    return tell(answer.status === 429 ? 429 : 502, `The free AI is busy now. Please try again in a minute. ${USE_YOUR_OWN}`);
  }
  return new Response(answer.body, {
    headers: { "Content-Type": answer.headers.get("content-type") ?? "text/event-stream", "Cache-Control": "no-store" },
  });
}
