"use client";
/**
 * The page's own booking form. It calls the same page operation the assistant's
 * book_appointment action calls, so both follow the clinic's rules on the server.
 */
import { useRef, useState, type FormEvent } from "react";
import type { ClinicPage } from "@/lib/clinic-page-types";
import type { PublicSlot } from "@/server/clinic-types";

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
  onDone: () => void;
}

export function BookingForm({ page, slot, onDone }: Props) {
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
        onDone();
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
    <section aria-labelledby="booking-heading" className="card">
      <h2 id="booking-heading">Book {slot.startsAt.label}</h2>
      <p>
        With {slot.doctorName}, {slot.durationMinutes} minutes, floor {slot.floor}.
      </p>
      <form ref={formRef} onSubmit={onSubmit} className="form-grid" noValidate>
        {error && !error.field ? (
          <p role="alert" className="notice error">
            {error.reason}
          </p>
        ) : null}
        <label>
          Patient&apos;s full name
          <input name="fullName" autoComplete="name" maxLength={80} required aria-invalid={error?.field === "fullName"} aria-describedby="fullName-error" />
          {fieldError("fullName")}
        </label>
        <label>
          Phone number
          <input name="phone" type="tel" autoComplete="tel" maxLength={24} required aria-invalid={error?.field === "phone"} aria-describedby="phone-error" />
          {fieldError("phone")}
        </label>
        <fieldset>
          <legend>Access support (optional)</legend>
          {ACCESS_NEEDS.map((need) => (
            <label key={need.id} className="check">
              <input type="checkbox" name="accessNeeds" value={need.id} /> {need.name}
            </label>
          ))}
        </fieldset>
        <label>
          Reason for the visit (optional)
          <textarea name="note" maxLength={300} rows={3} />
        </label>
        <div className="actions">
          <button type="submit" disabled={busy}>
            {busy ? "Booking…" : "Book the appointment"}
          </button>
          <button type="button" className="secondary" onClick={onDone}>
            Choose another time
          </button>
        </div>
      </form>
    </section>
  );
}
