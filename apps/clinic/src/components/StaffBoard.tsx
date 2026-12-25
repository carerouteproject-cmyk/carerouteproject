"use client";
/**
 * The table of the staff view. It asks the clinic's API for the newest bookings every
 * few seconds and announces a new one politely, so a screen reader user hears it too.
 */
import { useEffect, useState } from "react";
import { MoveAppointment } from "./MoveAppointment";
import type { StaffAppointment } from "@/server/clinic-types";

/** How often the board asks for new bookings, in milliseconds. */
const REFRESH_MS = 5000;

export function StaffBoard() {
  const [rows, setRows] = useState<StaffAppointment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  /** Changes when an appointment is moved, so the board loads again at once. */
  const [moves, setMoves] = useState(0);

  useEffect(() => {
    let newest = "";
    let stopped = false;
    async function load() {
      try {
        const response = await fetch("/api/appointments/recent", { cache: "no-store" });
        const body = (await response.json()) as { ok: boolean; appointments?: StaffAppointment[] };
        if (stopped || !body.ok || !body.appointments) {
          return;
        }
        const first = body.appointments[0];
        if (first && newest && first.bookedAt !== newest) {
          setAnnouncement(`New booking ${first.codeHint}: ${first.doctorName}, ${first.startsAt.label}.`);
        }
        newest = first?.bookedAt ?? newest;
        setRows(body.appointments);
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [moves]);

  return (
    <>
      <MoveAppointment onMoved={() => setMoves((count) => count + 1)} />
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
      {failed && <p role="alert">The bookings could not be loaded. Retrying…</p>}
      {rows === null ? (
        <p>Loading bookings…</p>
      ) : rows.length === 0 ? (
        <p>No bookings yet. Book an appointment on the clinic&apos;s page or through CareRoute, and it appears here.</p>
      ) : (
        <table className="staff-table">
          <caption className="visually-hidden">Newest bookings first, refreshed every 5 seconds</caption>
          <thead>
            <tr>
              <th scope="col">Code</th>
              <th scope="col">Appointment</th>
              <th scope="col">Doctor</th>
              <th scope="col">Prepare</th>
              <th scope="col">Booked</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.bookedAt}>
                <td>{row.codeHint}</td>
                <td>{row.startsAt.label}</td>
                <td>{row.doctorName}</td>
                <td>{row.accessSupport.length ? row.accessSupport.join(", ") : "Nothing special"}</td>
                <td>{new Date(row.bookedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
