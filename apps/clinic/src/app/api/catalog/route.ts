/**
 * GET /api/catalog — the clinic's public facts, specialties and doctors.
 */
import { guarded, json } from "@/server/http";
import { loadCatalog } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function GET() {
  return guarded(async () => json({ ok: true, ...(await loadCatalog()) }));
}
