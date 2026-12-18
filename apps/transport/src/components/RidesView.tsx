"use client";
/**
 * The rides site's own interface, rendered from the page object's snapshot.
 */
import { usePageSnapshot } from "@careroute/agent-kit/react";
import { useState } from "react";
import type { RidesPage } from "@/lib/rides-page-types";
import { QuoteForm } from "./QuoteForm";
import { RideBookingForm } from "./RideBookingForm";

/** Cents as dollars, such as "$9.00". */
const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

export function RidesView({ page }: { page: RidesPage }) {
  const { info, panel, lastRide } = usePageSnapshot(page);
  const [booking, setBooking] = useState(false);

  return (
    <div className="rides">
      <section aria-labelledby="facts-heading" className="card">
        <h1 id="facts-heading">Book a ride</h1>
        <dl className="facts">
          <dt>Hours</dt>
          <dd>{info.facts.serviceHours}</dd>
          <dt>Area</dt>
          <dd>{info.facts.serviceArea}</dd>
          <dt>Accessibility</dt>
          <dd>{info.facts.accessibility}</dd>
          <dt>Phone</dt>
          <dd>{info.facts.phone}</dd>
        </dl>
        <h2>Vehicles</h2>
        <ul>
          {info.rideTypes.map((type) => (
            <li key={type.id}>
              <strong>{type.name}</strong>: {type.description} {money(type.baseFareCents)} plus {money(type.perMinuteCents)} per minute.
            </li>
          ))}
        </ul>
      </section>

      <QuoteForm page={page} info={info} onQuoted={() => setBooking(false)} />

      <section aria-labelledby="quote-heading" className="card" aria-live="polite">
        <h2 id="quote-heading">Your price</h2>
        {panel.refusal ? (
          <p className="notice error">{panel.refusal}</p>
        ) : panel.quote ? (
          <>
            <dl className="quote">
              <dt>Pickup</dt>
              <dd>
                {panel.quote.pickupAt.label}, {panel.quote.fromZone}
              </dd>
              <dt>Arrival</dt>
              <dd>
                About {panel.quote.arrivalAt.label}, {panel.quote.toZone}
              </dd>
              <dt>Vehicle</dt>
              <dd>
                {panel.quote.rideTypeName}, {panel.quote.passengers} passenger{panel.quote.passengers === 1 ? "" : "s"}
              </dd>
              <dt>Fixed fare</dt>
              <dd>{panel.quote.fare.label}</dd>
            </dl>
            {!booking ? (
              <button type="button" onClick={() => setBooking(true)}>
                Book this ride
              </button>
            ) : null}
          </>
        ) : (
          <p>Fill in the ride above, or ask the assistant, to see the price.</p>
        )}
      </section>

      {booking && panel.request && panel.quote ? (
        <RideBookingForm page={page} info={info} request={panel.request} onDone={() => setBooking(false)} />
      ) : null}

      {lastRide ? (
        <section aria-labelledby="booked-heading" className="card success" role="status">
          <h2 id="booked-heading">Your ride is booked</h2>
          <p>
            Code <strong>{lastRide.code}</strong>: {lastRide.rideTypeName}, pickup {lastRide.pickupAt.label}. Fare {lastRide.fare.label}.
          </p>
          {lastRide.assistance.length ? <p>Driver help: {lastRide.assistance.join(", ")}.</p> : null}
          <p>{lastRide.pickupAdvice}</p>
        </section>
      ) : null}
    </div>
  );
}
