/**
 * /api/appointments/move — the front desk moves an appointment (the staff view).
 *
 * GET ?input={"code":"…"} lists the next free times with the same doctor. POST moves the
 * appointment to one of them. Both need the appointment's code.
 */
import { bookingStatusSchema } from "@careroute/agent-kit/bookings";
import { appointmentMoveSchema } from "@careroute/domain/clinic";
import { guarded, json, parseBody, parseQuery } from "@/server/http";
import { listMoveOptions, moveAppointment } from "@/server/clinic-repository";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return guarded(async () => {
    const input = parseQuery(request, bookingStatusSchema);
    return input.ok ? json(await listMoveOptions(input.data.code)) : input.response;
  });
}

export function POST(request: Request) {
  return guarded(async () => {
    const body = await parseBody(request, appointmentMoveSchema);
    return body.ok ? json(await moveAppointment(body.data)) : body.response;
  });
}
