"use client";
/**
 * The front desk moves an appointment: the doctor is delayed, so the patient gets another
 * time. CareRoute then notices and offers to move the ride and the delivery.
 *
 * The board is public in this demo, so moving needs the whole appointment code. A link
 * from the visitor's errand brings it in the hash (#code=…), which never reaches a server
 * log.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";

/** A free time the appointment can move to. */
interface MoveOption {
  slotId: string;
  startsAt: string;
}

export function MoveAppointment({ onMoved }: { onMoved: () => void }) {
  const [code, setCode] = useState("");
  const [options, setOptions] = useState<MoveOption[]>([]);
  const [message, setMessage] = useState("");

  const find = useCallback(async (value: string) => {
    const wanted = value.trim().toUpperCase();
    setCode(wanted);
    setOptions([]);
    const response = await fetch(`/api/appointments/move?input=${encodeURIComponent(JSON.stringify({ code: wanted }))}`, { cache: "no-store" });
    const body = (await response.json()) as { ok: boolean; reason?: string; options?: MoveOption[] };
    setOptions(body.options ?? []);
    setMessage(body.ok ? (body.options?.length ? "" : "This doctor has no other free time.") : (body.reason ?? "Please try again."));
  }, []);

  useEffect(() => {
    const given = new URLSearchParams(window.location.hash.slice(1)).get("code");
    if (given) {
      find(given).catch(() => setMessage("The free times could not be loaded."));
    }
  }, [find]);

  async function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slotId = new FormData(event.currentTarget).get("slotId");
    const response = await fetch("/api/appointments/move", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, slotId }) });
    const body = (await response.json()) as { ok: boolean; reason?: string; startsAt?: string };
    if (body.ok) {
      setOptions([]);
      onMoved();
    }
    setMessage(body.ok ? `Moved to ${body.startsAt}. The patient's assistant will see it.` : (body.reason ?? "Please try again."));
  }

  return (
    <div className="staff-move">
      <h3>Doctor delayed? Move an appointment</h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          find(code).catch(() => setMessage("The free times could not be loaded."));
        }}
      >
        <label>
          Appointment code
          <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="CL-······" maxLength={9} required />
        </label>
        <button type="submit" className="btn btn-light">
          Find free times
        </button>
      </form>
      {options.length ? (
        <form onSubmit={move}>
          <label>
            New time
            <select name="slotId">
              {options.map((option) => (
                <option key={option.slotId} value={option.slotId}>
                  {option.startsAt}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-dark">
            Move the appointment
          </button>
        </form>
      ) : null}
      <p role="status">{message}</p>
    </div>
  );
}
