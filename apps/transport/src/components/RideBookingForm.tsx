"use client";
/**
 * The page's own booking form for a quoted ride. It calls the same page operation the
 * assistant's book_ride action calls, so both follow the service's rules on the server.
 */
import { useRef, useState, type FormEvent } from "react";
import type { RideRequest, RidesPage } from "@/lib/rides-page-types";
import type { RidesInfo } from "@/server/rides-types";

interface Props {
  page: RidesPage;
  info: RidesInfo;
  request: RideRequest;
  onDone: () => void;
}

export function RideBookingForm({ page, info, request, onDone }: Props) {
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
        ...request,
        pickupAddress: String(form.get("pickupAddress") ?? ""),
        dropoffAddress: String(form.get("dropoffAddress") ?? ""),
        fullName: String(form.get("fullName") ?? ""),
        phone: String(form.get("phone") ?? ""),
        assistance: form.getAll("assistance").map(String),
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

  /** A text input with its label and, when it is the refused field, the reason. */
  const input = (name: string, label: string, type = "text", autoComplete = "off", maxLength = 120) => (
    <label>
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLength}
        required
        aria-invalid={error?.field === name}
        aria-describedby={`${name}-error`}
      />
      {error?.field === name ? (
        <span className="field-error" id={`${name}-error`}>
          {error.reason}
        </span>
      ) : null}
    </label>
  );

  return (
    <section aria-labelledby="book-heading" className="card">
      <h2 id="book-heading">Your details</h2>
      <form ref={formRef} onSubmit={onSubmit} className="form-grid" noValidate>
        {error && !error.field ? (
          <p role="alert" className="notice error">
            {error.reason}
          </p>
        ) : null}
        {error && error.field && !["pickupAddress", "dropoffAddress", "fullName", "phone"].includes(error.field) ? (
          <p role="alert" className="notice error">
            {error.reason} Change the ride above and price it again.
          </p>
        ) : null}
        {input("pickupAddress", "Pickup address", "text", "street-address")}
        {input("dropoffAddress", "Drop-off address")}
        {input("fullName", "Passenger's full name", "text", "name", 80)}
        {input("phone", "Phone number for the driver", "tel", "tel", 24)}
        <fieldset>
          <legend>Help from the driver (optional)</legend>
          {info.assistance.map((option) => (
            <label key={option.id} className="check">
              <input type="checkbox" name="assistance" value={option.id} /> {option.name}
            </label>
          ))}
        </fieldset>
        <label>
          Note for the driver (optional)
          <textarea name="note" maxLength={300} rows={2} />
        </label>
        <div className="actions">
          <button type="submit" disabled={busy}>
            {busy ? "Booking…" : "Book the ride"}
          </button>
          <button type="button" className="secondary" onClick={onDone}>
            Back
          </button>
        </div>
      </form>
    </section>
  );
}
