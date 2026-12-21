"use client";
/**
 * The page's own booking form. It calls the same page operation the assistant's
 * book_appointment action calls, so both follow the clinic's rules on the server.
 */
import { useRef, useState, type FormEvent } from "react";
import { roomOf } from "@/lib/clinic-calendar";
import type { ClinicPage } from "@/lib/clinic-page-types";
import type { PublicSlot } from "@/server/clinic-types";
import { Portrait } from "./Portrait";

/** The access support the clinic arranges (mirrors @careroute/domain/clinic). */
const ACCESS_NEEDS = [
  { id: "wheelchair", name: "Wheelchair access" },
  { id: "sign-language", name: "Sign language interpreter" },
  { id: "large-print", name: "Large-print documents" },
  { id: "companion", name: "A companion joins the visit" },
];

interface Props {
  page: ClinicPage;
  slot: PublicSlot;
  /** The slot's start time, such as "10:30 AM", for the button. */
  time: string;
  /** The day and time, such as "Mon, Dec 21 at 10:30 AM". */
  when: string;
  /** The visitor wants another time. */
  onCancel: () => void;
  onBooked: () => void;
  /** Access support to start checked, such as what a partner site's visitor asked for. */
  accessNeeds?: string[];
}

export function BookingForm({ page, slot, time, when, onCancel, onBooked, accessNeeds = [] }: Props) {
  const [error, setError] = useState<{ field?: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await page.book({
        slotId: slot.slotId,
        fullName: String(form.get("fullName") ?? ""),
        phone: String(form.get("phone") ?? ""),
        accessNeeds: form.getAll("accessNeeds").map(String),
        note: String(form.get("note") ?? ""),
      });
      if (result.ok) {
        onBooked();
        return;
      }
      setError({ field: result.field, reason: result.reason });
      // Focus moves belong to the page's handler, never to the shared operation.
      const target = result.field ? formRef.current?.elements.namedItem(result.field) : null;
      if (target instanceof HTMLElement) {
        target.focus();
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (name: string) =>
    error?.field === name ? (
      <span className="field-error" id={`${name}-error`}>
        {error.reason}
      </span>
    ) : null;

  return (
    <section aria-labelledby="booking-heading" className="visit-card">
      <div className="visit-summary">
        <Portrait doctorId={slot.doctorId} name={slot.doctorName} />
        <div>
          <h3 id="booking-heading">{when}</h3>
          <p>
            {slot.doctorName}, {slot.durationMinutes} minutes
          </p>
          <p>{roomOf(slot)}</p>
        </div>
      </div>
      <form ref={formRef} onSubmit={onSubmit} noValidate>
        {error && !error.field ? (
          <p role="alert" className="form-error">
            {error.reason}
          </p>
        ) : null}
        <label className="form-field">
          Patient&apos;s full name
          <input name="fullName" autoComplete="name" maxLength={80} required aria-invalid={error?.field === "fullName"} aria-describedby="fullName-error" />
          {fieldError("fullName")}
        </label>
        <label className="form-field">
          Phone number
          <input name="phone" type="tel" autoComplete="tel" maxLength={24} required aria-invalid={error?.field === "phone"} aria-describedby="phone-error" />
          {fieldError("phone")}
        </label>
        <fieldset>
          <legend>What would help you? (optional)</legend>
          <div className="helps">
            {ACCESS_NEEDS.map((need) => (
              <label key={need.id} className="help">
                <input type="checkbox" name="accessNeeds" value={need.id} defaultChecked={accessNeeds.includes(need.id)} />
                <span>{need.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="form-field">
          Reason for the visit (optional)
          <textarea name="note" maxLength={300} rows={2} />
        </label>
        <button type="submit" className="btn btn-dark" disabled={busy}>
          {busy ? "Booking…" : `Book ${time}`}
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Choose another time
        </button>
      </form>
    </section>
  );
}
