/**
 * GET /api/info — the service's public facts, ride types, zones and driver help.
 */
import { guarded, json } from "@/server/http";
import { loadInfo } from "@/server/rides-repository";

export const dynamic = "force-dynamic";

export function GET() {
  return guarded(async () => json({ ok: true, ...(await loadInfo()) }));
}
