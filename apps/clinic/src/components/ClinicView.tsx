"use client";
/**
 * The clinic's own interface, rendered from the page object's snapshot.
 */
import { usePageSnapshot } from "@careroute/agent-kit/react";
import { useState } from "react";
import type { ClinicPage } from "@/lib/clinic-page-types";
import type { PublicSlot } from "@/server/clinic-types";
import { BookingForm } from "./BookingForm";
import { SearchForm } from "./SearchForm";

export function ClinicView({ page }: { page: ClinicPage }) {
  const snapshot = usePageSnapshot(page);
  const { catalog, panel, lastBooking } = snapshot;
  const [selected, setSelected] = useState<PublicSlot | null>(null);
  const specialtyName = (id: string) => catalog.specialties.find((item) => item.id === id)?.name ?? id;

  return (
    <div className="clinic">
      <section aria-labelledby="facts-heading" className="card">
        <h1 id="facts-heading">Book an appointment</h1>
        <dl className="facts" id="clinic-facts">
          <dt>Address</dt>
          <dd>{catalog.facts.address}</dd>
          <dt>Opening hours</dt>
          <dd>{catalog.facts.openingHours}</dd>
          <dt>Accessibility</dt>
          <dd>{catalog.facts.accessibility}</dd>
          <dt>Phone</dt>
          <dd>{catalog.facts.phone}</dd>
        </dl>
      </section>

      <SearchForm page={page} catalog={catalog} />

      <section aria-labelledby="results-heading" className="card" aria-live="polite">
        <h2 id="results-heading">Free times</h2>
        {panel.refusal ? (
          <p className="notice error">{panel.refusal}</p>
        ) : panel.criteria === null ? (
          <p>Search above, or ask the assistant, to see free times.</p>
        ) : panel.slots.length === 0 ? (
          <p>No free times match. Try other dates or another doctor.</p>
        ) : (
          <ul className="slots">
            {panel.slots.map((slot) => (
              <li key={slot.slotId}>
                <div>
                  <strong>{slot.startsAt.label}</strong>
                  <span>
                    {slot.doctorName} · {specialtyName(slot.specialtyId)} · floor {slot.floor}
                    {slot.stepFreeRoom ? " · step-free room" : " · room has steps"}
                  </span>
                </div>
                <button type="button" onClick={() => setSelected(slot)} aria-pressed={selected?.slotId === slot.slotId}>
                  Choose this time
                </button>
              </li>
            ))}
          </ul>
        )}
        {panel.truncated ? <p>Showing the first times only. Narrow the dates to see more.</p> : null}
      </section>

      {selected ? <BookingForm page={page} slot={selected} onDone={() => setSelected(null)} /> : null}

      {lastBooking ? (
        <section aria-labelledby="booked-heading" className="card success" role="status">
          <h2 id="booked-heading">Your appointment is booked</h2>
          <p>
            Code <strong>{lastBooking.code}</strong>: {lastBooking.startsAt.label} with {lastBooking.doctorName}.
          </p>
          {lastBooking.accessSupport.length ? <p>Access support: {lastBooking.accessSupport.join(", ")}.</p> : null}
          <p>{lastBooking.arrival}</p>
        </section>
      ) : null}
    </div>
  );
}
