"use client";
/**
 * Booking in one place: what the visitor needs, who they want to see and when. Every
 * choice runs the same search the assistant's show_appointment_times action runs, and the
 * choices are read back from the page object, so when the assistant shows times the
 * buttons here follow.
 */
import { usePageSnapshot } from "@careroute/agent-kit/react";
import { useEffect, useRef, useState } from "react";
import { addDays, clinicToday, datePart, groupSlots, openDays, SEARCH_DAYS, timeOf, whenOf } from "@/lib/clinic-calendar";
import type { ClinicPage, SlotSearchInput } from "@/lib/clinic-page-types";
import type { PublicSlot } from "@/server/clinic-types";
import { BookingForm } from "./BookingForm";
import { Icon, type IconName } from "./Icon";
import { Portrait } from "./Portrait";
import { Ticket } from "./Ticket";

/** Each specialty in the visitor's words, with its icon. */
const NEEDS: Record<string, { need: string; icon: IconName }> = {
  "general-practice": { need: "A check-up", icon: "stethoscope" },
  cardiology: { need: "My heart", icon: "heart" },
  ophthalmology: { need: "My eyes", icon: "eye" },
  physiotherapy: { need: "Moving better", icon: "walk" },
};

/** Days listed when the clinic had more times than one answer holds. */
const DAYS_WHEN_CUT = 2;

/** A full date, such as "Monday, December 21". */
const longDate = (day: string) => datePart(day, { weekday: "long", month: "long", day: "numeric" });

export function VisitPlanner({ page }: { page: ClinicPage }) {
  const { catalog, panel, lastBooking } = usePageSnapshot(page);
  const [today] = useState(clinicToday);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const aside = useRef<HTMLDivElement>(null);

  const soonest = { fromDate: today, toDate: addDays(today, SEARCH_DAYS - 1) };
  const criteria: SlotSearchInput = panel.criteria ?? { specialtyId: catalog.specialties[0]?.id, ...soonest };
  const doctor = catalog.doctors.find((item) => item.id === criteria.doctorId);
  const specialtyId = doctor?.specialtyId ?? criteria.specialtyId;
  const stepFreeOnly = criteria.stepFreeOnly ?? false;
  const doctors = catalog.doctors.filter((item) => (!specialtyId || item.specialtyId === specialtyId) && (!stepFreeOnly || item.stepFreeRoom));
  // A chosen time stays chosen only while it is on the page.
  const selected = panel.slots.find((slot) => slot.slotId === slotId) ?? null;
  const groups = groupSlots(panel.slots);
  const shown = panel.truncated ? groups.slice(0, DAYS_WHEN_CUT) : groups;

  /** Search with some choices changed. */
  async function search(changes: Partial<SlotSearchInput>) {
    setBusy(true);
    try {
      await page.showTimes({ ...criteria, specialtyId, ...changes });
    } finally {
      setBusy(false);
    }
  }

  // The first times are there before the visitor chooses anything.
  useEffect(() => {
    if (page.getSnapshot().panel.criteria === null) void search({});
    // Once per page: later searches come from the visitor or the assistant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  /** Keep only step-free rooms, or all. A doctor whose room has steps is no longer chosen. */
  function chooseStepFree(only: boolean) {
    const keep = !only || !doctor || doctor.stepFreeRoom;
    void search({ stepFreeOnly: only, doctorId: keep ? criteria.doctorId : undefined });
  }

  /** Choose a time and bring the visitor to the form. */
  function choose(slot: PublicSlot) {
    setSlotId(slot.slotId);
    requestAnimationFrame(() => {
      aside.current?.focus({ preventScroll: true });
      aside.current?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div className="planner">
      <div className="planner-choices">
        <section aria-labelledby="need-heading">
          <h3 id="need-heading">
            <span className="step-number" aria-hidden="true">
              1
            </span>
            What do you need?
          </h3>
          <div className="needs">
            {catalog.specialties.map((specialty) => (
              <button
                key={specialty.id}
                type="button"
                className="choice need"
                aria-pressed={specialty.id === specialtyId}
                onClick={() => search({ specialtyId: specialty.id, doctorId: undefined })}
              >
                <Icon name={NEEDS[specialty.id]?.icon ?? "stethoscope"} boxed />
                <b>{NEEDS[specialty.id]?.need ?? specialty.name}</b>
                <small>{specialty.name}</small>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="doctor-heading">
          <div className="planner-head">
            <h3 id="doctor-heading">
              <span className="step-number" aria-hidden="true">
                2
              </span>
              Who would you like to see?
            </h3>
            <label className="toggle">
              <input type="checkbox" checked={stepFreeOnly} onChange={(event) => chooseStepFree(event.target.checked)} />
              <span className="switch" aria-hidden="true" />
              Step-free rooms only
            </label>
          </div>
          <div className="doctors">
            {doctors.length > 1 ? (
              <button type="button" className="choice doctor" aria-pressed={!doctor} onClick={() => search({ doctorId: undefined })}>
                <span className="portrait">
                  <Icon name="people" />
                </span>
                <span>
                  <b>Any doctor</b>
                  <small>The first free time</small>
                </span>
              </button>
            ) : null}
            {doctors.map((item) => (
              <button
                key={item.id}
                type="button"
                className="choice doctor"
                aria-pressed={item.id === doctor?.id || (doctors.length === 1 && !doctor)}
                onClick={() => search({ doctorId: item.id })}
              >
                <Portrait doctorId={item.id} name={item.fullName} />
                <span>
                  <b>{item.fullName}</b>
                  <small>{item.languages.join(", ")}</small>
                  <small>
                    {item.floor === 0 ? "Ground floor" : `Floor ${item.floor}`}, {item.stepFreeRoom ? "step-free room" : "room has steps"}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="time-heading">
          <h3 id="time-heading">
            <span className="step-number" aria-hidden="true">
              3
            </span>
            When suits you?
          </h3>
          <div className="days" role="group" aria-label="Day">
            <button type="button" className="choice day day-soonest" aria-pressed={criteria.fromDate !== criteria.toDate} onClick={() => search(soonest)}>
              <b>Soonest</b>
              <small>Any day</small>
            </button>
            {openDays(today).map((day) => (
              <button
                key={day}
                type="button"
                className="choice day"
                aria-pressed={criteria.fromDate === day && criteria.toDate === day}
                aria-label={longDate(day)}
                onClick={() => search({ fromDate: day, toDate: day })}
              >
                <small>{datePart(day, { weekday: "short" })}</small>
                <b>{datePart(day, { day: "numeric" })}</b>
                <small>{datePart(day, { month: "short" })}</small>
              </button>
            ))}
          </div>

          <div className="times" aria-busy={busy || panel.criteria === null}>
            {/* Only a short sentence is announced, not every time. */}
            <p className="visually-hidden" role="status">
              {panel.criteria && !panel.refusal ? `${panel.slots.length} free times shown.` : ""}
            </p>
            {panel.refusal ? (
              <p className="form-error" role="alert">
                {panel.refusal}
              </p>
            ) : panel.criteria === null ? (
              <p className="empty">Looking for free times…</p>
            ) : shown.length === 0 ? (
              <p className="empty">No free times here. Try another day or another doctor.</p>
            ) : (
              shown.map(({ day, doctors: byDoctor }) => (
                <div key={day} className="times-day">
                  <h4>{longDate(day)}</h4>
                  {byDoctor.map((slots) => {
                    const { doctorId, doctorName } = slots[0]!;
                    return (
                      <div key={doctorId} className="times-doctor">
                        <p>
                          <Portrait doctorId={doctorId} name={doctorName} />
                          {doctorName}
                        </p>
                        <div className="times-grid">
                          {slots.map((slot) => (
                            <button
                              key={slot.slotId}
                              type="button"
                              className="choice time"
                              aria-pressed={slot.slotId === selected?.slotId}
                              aria-label={`${timeOf(slot)}, ${longDate(day)}, with ${doctorName}`}
                              onClick={() => choose(slot)}
                            >
                              {timeOf(slot)}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
            {panel.truncated ? <p className="empty">There are more free times. Choose a day above to see them.</p> : null}
          </div>
        </section>
      </div>

      <div className="planner-visit" ref={aside} tabIndex={-1} role="region" aria-label="Your visit">
        {selected ? (
          <BookingForm key={selected.slotId} page={page} slot={selected} time={timeOf(selected)} when={whenOf(selected)} onDone={() => setSlotId(null)} />
        ) : lastBooking ? (
          <Ticket booking={lastBooking} />
        ) : (
          <div className="visit-card visit-empty">
            <Icon name="clock" boxed />
            <h3>Your visit</h3>
            <p>Choose a time and it appears here. Then we only need a name and a phone number.</p>
          </div>
        )}
      </div>
    </div>
  );
}
