/**
 * GET /api/appointments/recent — the newest bookings for the clinic staff view (/staff).
 *
 * Public in this demo, so it returns times, doctors, access support and part of each code: never
 * a patient's name or phone.
 */
import { guarded, json } from "@/server/http";
import { listRecentAppointments } from "@/server/clinic-repository";
import { succeed } from "@careroute/domain";

export const dynamic = "force-dynamic";

export function GET() {
  return guarded(async () => json(succeed({ appointments: await listRecentAppointments() })));
}
