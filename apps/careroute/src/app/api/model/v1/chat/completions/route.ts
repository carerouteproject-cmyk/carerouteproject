/**
 * POST /api/model/v1/chat/completions — the model this site pays for (see
 * @careroute/agent-kit/funded-model). The page uses it only while the visitor has no key
 * of their own, and only on builds with FUNDED_MODEL_KEY set (scripts/sync-runtime.mjs).
 */
import { siteFundedCompletion } from "@careroute/agent-kit/funded-model";
import { countInWindow } from "@careroute/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const POST = (request: Request) => siteFundedCompletion(request, countInWindow);
