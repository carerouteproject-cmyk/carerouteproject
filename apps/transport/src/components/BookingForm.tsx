"use client";
/**
 * The page's own booking form. It calls the same page operation the assistant's book_ride
 * action calls, so both follow the service's rules on the server.
 */
import { useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { clockOf } from "@/lib/rides-calendar";
import type { RideRequest, RidesPage } from "@/lib/rides-page-types";
import type { RideQuote, RidesInfo } from "@/server/rides-types";
import type { PartnerRideRequest } from "@/lib/partner-booking";
import { PICTURES } from "./ride-pictures";

interface Props {
  page: RidesPage;
  info: RidesInfo;
  quote: RideQuote;
  request: RideRequest;
  /** The trip changed and its new price has not arrived: nothing can be booked yet. */
  updating: boolean;
  /** The visitor wants another vehicle. */
  onCancel: () => void;
  onBooked: () => void;
  /** What a partner site's visitor asked for: public addresses and driver help. */
  prefill?: Pick<PartnerRideRequest, "pickupAddress" | "dropoffAddress" | "assistance"> | null;
}

export function BookingForm({ page, info, quote, request, updating, onCancel, onBooked, prefill = null }: Props) {
  const [error, setError] = useState<{ field?: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const picture = PICTURES[quote.rideTypeId];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setBusy(true);
    setError(null);
    try {
      const result = await page.book({
        ...request,
        pickupAddress: text("pickupAddress"),
        dropoffAddress: text("dropoffAddress"),
        fullName: text("fullName"),
        phone: text("phone"),
        assistance: form.getAll("assistance").map(String),
        note: text("note"),
      });
      if (result.ok) {
        onBooked();
        return;
      }
      setError({ field: result.field, reason: result.reason });
      // Focus moves belong to the page's handler, never to the shared operation.
      const target = result.field ? formRef.current?.elements.namedItem(result.field) : null;
      if (target instanceof HTMLElement) target.focus();
    } catch {
      setError({ reason: `The ride could not be booked. Please try again or call ${info.facts.phone}.` });
    } finally {
      setBusy(false);
    }
  }

  /** The refused field says why under itself. Anything else goes on top of the form. */
  const ownField = error?.field && ["pickupAddress", "dropoffAddress", "fullName", "phone"].includes(error.field) ? error.field : null;
  const field = (name: string, label: string, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label className="form-field">
      {label}
      <input name={name} required aria-invalid={ownField === name} aria-describedby={`${name}-error`} {...props} />
      {ownField === name ? (
        <span className="field-error" id={`${name}-error`}>
          {error?.reason}
        </span>
      ) : null}
    </label>
  );

  return (
    <section aria-labelledby="booking-heading" className="visit-card">
      <div className="visit-summary">
        {picture ? <img className="ride-thumb" src={picture.src} alt="" width={picture.width} height={picture.height} /> : null}
        <div>
          <h3 id="booking-heading">
            {quote.fromZone} to {quote.toZone}, {quote.fare.label}
          </h3>
          <p>
            {quote.rideTypeName}. Pickup {quote.pickupAt.label}, arriving about {clockOf(quote.arrivalAt.iso)}.
          </p>
        </div>
      </div>
      <form ref={formRef} onSubmit={onSubmit} noValidate>
        {error && !ownField ? (
          <p role="alert" className="form-error">
            {error.reason}
          </p>
        ) : null}
        {field("pickupAddress", `Pickup address in ${quote.fromZone}`, { autoComplete: "street-address", maxLength: 120, defaultValue: prefill?.pickupAddress })}
        {field("dropoffAddress", `Drop-off address in ${quote.toZone}`, { autoComplete: "off", maxLength: 120, defaultValue: prefill?.dropoffAddress })}
        {field("fullName", "Passenger's full name", { autoComplete: "name", maxLength: 80 })}
        {field("phone", "Phone the driver can call", { type: "tel", autoComplete: "tel", maxLength: 24 })}
        <fieldset>
          <legend>How can the driver help? (optional)</legend>
          <div className="helps">
            {info.assistance.map((help) => (
              <label key={help.id} className="help">
                <input type="checkbox" name="assistance" value={help.id} defaultChecked={prefill?.assistance.includes(help.id)} />
                <span>{help.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="form-field">
          Note for the driver (optional)
          <textarea name="note" maxLength={300} rows={2} />
        </label>
        <button type="submit" className="btn btn-dark" disabled={busy || updating}>
          {busy ? "Booking…" : `Book for ${quote.fare.label}`}
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Choose another vehicle
        </button>
      </form>
    </section>
  );
}
