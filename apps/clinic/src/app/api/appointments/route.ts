/**
 * POST /api/appointments — book an appointment.
 *
 * Callers: the clinic page's own form, the clinic assistant (after the visitor confirms
 * in the dialog) and the booking window partner sites open. All share these rules.
 */
import { bookingSchema } from "@careroute/domain/clinic";
import { guarded, json, parseBody } from "@/server/http";
import { bookAppointment } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, bookingSchema);
    if (!body.ok) {
      return body.response;
    }
    return json(await bookAppointment(body.data));
  });
}
