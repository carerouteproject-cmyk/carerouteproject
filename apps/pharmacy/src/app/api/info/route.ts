/**
 * GET /api/info — the pharmacy's public facts, categories, zones and delivery rules.
 */
import { guarded, json } from "@/server/http";
import { loadInfo } from "@/server/pharmacy-repository";

export const dynamic = "force-dynamic";

export function GET() {
  return guarded(async () => json({ ok: true, ...loadInfo() }));
}
