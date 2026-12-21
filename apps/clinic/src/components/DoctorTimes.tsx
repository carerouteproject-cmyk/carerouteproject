"use client";
/**
 * What opens under a doctor's card: their days, the free times of one day and, once a
 * time is chosen, the booking form. It shows the page object's last search, so it looks
 * the same whether the visitor or the assistant ran it.
 */
import { useEffect, useRef, useState } from "react";
import { datePart, dayOf, openDays, timeOf, whenOf } from "@/lib/clinic-calendar";
import type { ClinicPage, ResultsPanel } from "@/lib/clinic-page-types";
import type { PublicDoctor } from "@/server/clinic-types";
import type { PartnerBookingRequest } from "@/lib/partner-booking";
import { BookingForm } from "./BookingForm";
import { Icon } from "@careroute/agent-kit/icon";

/** A full date, such as "Monday, December 21". */
const longDate = (day: string) => datePart(day, { weekday: "long", month: "long", day: "numeric" });

interface Props {
  page: ClinicPage;
  doctor: PublicDoctor;
  /** The search to show. */
  results: ResultsPanel;
  /** Other doctors with times in the same search, such as one the assistant ran for a specialty. */
  others: PublicDoctor[];
  /** The first day listed: today, as YYYY-MM-DD. */
  today: string;
  /** Open another doctor. */
  onDoctor: (doctor: PublicDoctor) => void;
  onClose: () => void;
  onBooked: () => void;
  /** A partner site's request for this doctor: its time starts chosen. */
  partner?: PartnerBookingRequest | null;
}

export function DoctorTimes({ page, doctor, results, others, today, onDoctor, onClose, onBooked, partner }: Props) {
  const [slotId, setSlotId] = useState<string | null>(partner?.slotId ?? null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLDivElement>(null);

  const slots = results.slots.filter((slot) => slot.doctorId === doctor.id);
  // One day at a time keeps this short: the first with free times, or the one asked for.
  const { fromDate, toDate } = results.criteria!;
  const day = slots[0] ? dayOf(slots[0]) : fromDate === toDate ? fromDate : null;
  const times = slots.filter((slot) => dayOf(slot) === day);
  // A chosen time stays chosen only while it is on the page.
  const selected = times.find((slot) => slot.slotId === slotId) ?? null;

  // Bring the form into view when a time is chosen.
  useEffect(() => {
    if (slotId) {
      form.current?.focus({ preventScroll: true });
      form.current?.scrollIntoView({ block: "nearest" });
    }
  }, [slotId]);

  /** Show the doctor's free times on another day. */
  async function showDay(date: string) {
    setBusy(true);
    try {
      await page.showTimes({ specialtyId: doctor.specialtyId, doctorId: doctor.id, fromDate: date, toDate: date });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="opened" aria-labelledby="times-heading">
      <div className="opened-head">
        <h3 id="times-heading">Free times with {doctor.fullName}</h3>
        <button type="button" className="round-toggle" aria-label="Close the free times" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="days" role="group" aria-label="Day">
        {openDays(today).map((date) => (
          <button key={date} type="button" className="choice day" aria-pressed={date === day} aria-label={longDate(date)} onClick={() => showDay(date)}>
            <small>{datePart(date, { weekday: "short" })}</small>
            <b>{datePart(date, { day: "numeric" })}</b>
            <small>{datePart(date, { month: "short" })}</small>
          </button>
        ))}
      </div>
      <div className="times" aria-busy={busy}>
        {/* Only a short sentence is announced, not every time. */}
        <p className="visually-hidden" role="status">
          {day && times.length ? `${times.length} free times on ${longDate(day)}.` : ""}
        </p>
        {results.refusal ? (
          <p className="form-error" role="alert">
            {results.refusal}
          </p>
        ) : times.length === 0 ? (
          <p className="empty" role="status">
            No free times{day ? ` on ${longDate(day)}` : " in these days"}. Try another day.
          </p>
        ) : (
          <>
            <h4>{longDate(day!)}</h4>
            <div className="times-grid">
              {times.map((slot) => (
                <button
                  key={slot.slotId}
                  type="button"
                  className="choice time"
                  aria-pressed={slot.slotId === selected?.slotId}
                  aria-label={`${timeOf(slot)}, ${longDate(day!)}`}
                  onClick={() => setSlotId(slot.slotId)}
                >
                  {timeOf(slot)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {others.length ? (
        <p className="opened-others">
          Also free:
          {others.map((other) => (
            <button key={other.id} type="button" className="link-button" onClick={() => onDoctor(other)}>
              {other.fullName}
            </button>
          ))}
        </p>
      ) : null}
      {selected ? (
        <div className="opened-form" ref={form} tabIndex={-1} role="region" aria-label="Your visit">
          <BookingForm
            key={selected.slotId}
            page={page}
            slot={selected}
            time={timeOf(selected)}
            when={whenOf(selected)}
            onCancel={() => setSlotId(null)}
            onBooked={onBooked}
            accessNeeds={partner?.slotId === selected.slotId ? partner.accessNeeds : []}
          />
        </div>
      ) : null}
    </section>
  );
}
