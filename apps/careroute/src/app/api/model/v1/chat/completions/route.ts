/**
 * POST /api/model/v1/chat/completions — the model CareRoute pays for (see
 * @careroute/agent-kit/funded-model). The page uses it only while the visitor has no key
 * of their own, and only on builds with FUNDED_MODEL_KEY set (scripts/sync-runtime.mjs).
 *
 * DATABASE_URL is optional here: with it, the day's limits hold across every server
 * instance. CareRoute stores nothing else.
 */
import { countInWindow } from "@careroute/db";
import { fundedCompletion } from "@careroute/agent-kit/funded-model";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** The model in public/careroute_coordinator.hocon. */
const MODEL = "alibaba/qwen3.8-flash";

/** A whole errand uses about 300,000 tokens. */
const amount = (value: string | undefined, fallback: number) => (Number(value) > 0 ? Number(value) : fallback);

export function POST(request: Request): Promise<Response> {
  return fundedCompletion(request, {
    key: process.env.FUNDED_MODEL_KEY,
    upstream: process.env.FUNDED_MODEL_URL ?? "https://api.otari.ai/api/v1",
    model: MODEL,
    dailyTokens: amount(process.env.FUNDED_DAILY_TOKENS, 20_000_000),
    dailyTokensPerVisitor: amount(process.env.FUNDED_DAILY_TOKENS_PER_VISITOR, 1_500_000),
    count: countInWindow,
  });
}
