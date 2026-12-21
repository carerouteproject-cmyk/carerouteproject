"use client";
/**
 * Meet our doctors, and book with them: "See times" opens a doctor's free times under
 * their card. Opening runs the same search as the assistant's show_appointment_times
 * action and what is open is read back from the page object, so when the assistant shows
 * times the right doctor opens here.
 */
import { Ticket } from "@careroute/agent-kit/partner-page";
import { usePageSnapshot } from "@careroute/agent-kit/react";
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";
import { Fragment, useEffect, useRef, useState } from "react";
import { roomOf, soonestDays, whenOf } from "@/lib/clinic-calendar";
import type { ClinicPage, ResultsPanel } from "@/lib/clinic-page-types";
import type { ClinicCatalog, PublicDoctor } from "@/server/clinic-types";
import { readPartnerBooking, reportPartnerBooking } from "@/lib/partner-booking";
import { DoctorTimes } from "./DoctorTimes";
import { initialsOf, picturesOf } from "./doctor-portraits";
import { Icon, type IconName } from "@careroute/agent-kit/icon";

/** Each specialty in the visitor's words, with its icon. */
const NEEDS: Record<string, { need: string; icon: IconName }> = {
  "general-practice": { need: "A check-up", icon: "stethoscope" },
  cardiology: { need: "My heart", icon: "heart" },
  ophthalmology: { need: "My eyes", icon: "eye" },
  physiotherapy: { need: "Moving better", icon: "walk" },
};

/**
 * @param props.catalog - The clinic's catalog, so the server already sends the cards.
 * @param props.page - The page object, or null while it loads.
 * @param props.failed - Whether the page object could not load.
 */
export function Doctors({ catalog, page, failed }: { catalog: ClinicCatalog; page: ClinicPage | null; failed: boolean }) {
  return (
    <section id="doctors" className="section wrap" aria-labelledby="doctors-heading">
      <p className="label" data-reveal="left">
        Book an appointment
      </p>
      <h2 id="doctors-heading">
        <RevealWords>Meet our doctors.</RevealWords>
      </h2>
      {failed ? (
        <p role="alert" className="form-error">
          The booking tools could not load. Please call {catalog.facts.phone}.
        </p>
      ) : null}
      {/* This stays the same element when the page object arrives, so its entrance is not lost. */}
      <div data-reveal="grow">{page ? <BookableTeam page={page} /> : <Team catalog={catalog} doctors={catalog.doctors} />}</div>
      <p className="example-note">Our doctors are fictional. Their portraits were made with AI and show no real person.</p>
    </section>
  );
}

/** The cards with everything that needs the page object: filters, free times and booking. */
function BookableTeam({ page }: { page: ClinicPage }) {
  const { catalog, panel, lastBooking } = usePageSnapshot(page);
  const [specialtyId, setSpecialtyId] = useState<string | null>(null);
  const [stepFreeOnly, setStepFreeOnly] = useState(false);
  /** The results the visitor closed: newer ones open again. */
  const [closed, setClosed] = useState<ResultsPanel | null>(null);
  const [nextFree, setNextFree] = useState<Record<string, string>>({});
  const [soonest] = useState(soonestDays);
  const section = useRef<HTMLDivElement>(null);
  const ticket = useRef<HTMLDivElement>(null);
  // A partner site's booking, when this page runs inside the clinic's booking window.
  const [partner] = useState(readPartnerBooking);
  const [bookingBefore] = useState(lastBooking);

  // Open the partner's doctor on the asked day, with the time chosen (see DoctorTimes).
  useEffect(() => {
    if (!partner) return;
    void page.showTimes({ specialtyId: partner.specialtyId, doctorId: partner.doctorId, fromDate: partner.day, toDate: partner.day }).then(() =>
      requestAnimationFrame(() => section.current?.querySelector(".opened")?.scrollIntoView({ block: "start" })),
    );
  }, [page, partner]);

  // Once booked here, the window returns the code to the partner's assistant.
  useEffect(() => {
    if (partner && lastBooking && lastBooking !== bookingBefore) reportPartnerBooking(lastBooking);
  }, [partner, lastBooking, bookingBefore]);

  const results = panel.criteria && panel !== closed ? panel : null;
  const openId = results ? (results.criteria?.doctorId ?? results.slots[0]?.doctorId) : undefined;
  const fits = (doctor: PublicDoctor) => (!specialtyId || doctor.specialtyId === specialtyId) && (!stepFreeOnly || doctor.stepFreeRoom);
  // A doctor the assistant opened is shown whatever the filters say.
  const doctors = catalog.doctors.filter((doctor) => fits(doctor) || doctor.id === openId);

  // Each card says when its doctor is next free. The clinic searches one specialty at a time.
  useEffect(() => {
    let current = true;
    void Promise.all(catalog.specialties.map((specialty) => page.findTimes({ specialtyId: specialty.id, ...soonest }))).then((answers) => {
      if (!current) return;
      const next: Record<string, string> = {};
      for (const slot of answers.flatMap((answer) => (answer.ok ? answer.slots : []))) next[slot.doctorId] ??= whenOf(slot);
      setNextFree(next);
    });
    return () => {
      current = false;
    };
  }, [page, catalog, soonest, lastBooking]);

  const close = () => setClosed(page.getSnapshot().panel);

  /** Open a doctor's next free times, or close them. */
  async function toggle(doctor: PublicDoctor) {
    if (doctor.id === openId) {
      close();
      return;
    }
    await page.showTimes({ specialtyId: doctor.specialtyId, doctorId: doctor.id, ...soonest });
    requestAnimationFrame(() => section.current?.querySelector(".opened")?.scrollIntoView({ block: "nearest" }));
  }

  /** Change the filters. An open doctor who no longer fits is closed. */
  function filter(nextSpecialty: string | null, nextStepFree: boolean) {
    setSpecialtyId(nextSpecialty);
    setStepFreeOnly(nextStepFree);
    const open = catalog.doctors.find((doctor) => doctor.id === openId);
    if (open && ((nextSpecialty && open.specialtyId !== nextSpecialty) || (nextStepFree && !open.stepFreeRoom))) close();
  }

  /** After booking, the ticket takes the place of the times. */
  function showTicket() {
    close();
    requestAnimationFrame(() => {
      ticket.current?.focus({ preventScroll: true });
      ticket.current?.scrollIntoView({ block: "center" });
    });
  }

  return (
    <div ref={section}>
      <div className="filters">
        <div className="needs" role="group" aria-label="What do you need?">
          <button type="button" className="choice need" aria-pressed={!specialtyId} onClick={() => filter(null, stepFreeOnly)}>
            <Icon name="people" /> Everyone
          </button>
          {catalog.specialties.map((specialty) => (
            <button
              key={specialty.id}
              type="button"
              className="choice need"
              aria-pressed={specialty.id === specialtyId}
              onClick={() => filter(specialty.id, stepFreeOnly)}
            >
              <Icon name={NEEDS[specialty.id]?.icon ?? "stethoscope"} /> {NEEDS[specialty.id]?.need ?? specialty.name}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={stepFreeOnly} onChange={(event) => filter(specialtyId, event.target.checked)} />
          <span className="switch" aria-hidden="true" />
          Step-free rooms only
        </label>
      </div>

      {lastBooking ? (
        <div className="booked" ref={ticket} tabIndex={-1}>
          <Ticket
            heading="Your appointment is booked"
            code={lastBooking.code}
            lines={[
              { label: "When", text: lastBooking.startsAt.label },
              { label: "Doctor", text: lastBooking.doctorName },
              { label: "Where", text: lastBooking.address },
              { label: "Access support", text: lastBooking.accessSupport.join(", ") },
            ]}
            advice={lastBooking.arrival}
          />
        </div>
      ) : null}
      {results && !openId ? (
        <p className="empty" role="status">
          {results.refusal ?? "No free times in these days. Open a doctor to see other days."}
        </p>
      ) : null}

      <Team
        catalog={catalog}
        doctors={doctors}
        nextFree={nextFree}
        openId={openId}
        onToggle={toggle}
        opened={(doctor) => (
          <DoctorTimes
            page={page}
            doctor={doctor}
            results={results!}
            others={catalog.doctors.filter((other) => other.id !== doctor.id && results!.slots.some((slot) => slot.doctorId === other.id))}
            today={soonest.fromDate}
            onDoctor={toggle}
            onClose={() => {
              close();
              // Back to the card's button, or to the filters if they hide this doctor.
              requestAnimationFrame(() =>
                (document.getElementById(`see-${doctor.id}`) ?? section.current?.querySelector<HTMLElement>(".need[aria-pressed=true]"))?.focus(),
              );
            }}
            onBooked={showTicket}
            partner={partner?.doctorId === doctor.id ? partner : null}
          />
        )}
      />
    </div>
  );
}

interface TeamProps {
  catalog: ClinicCatalog;
  doctors: PublicDoctor[];
  /** When each doctor is next free, by id. */
  nextFree?: Record<string, string>;
  openId?: string;
  /** Opens or closes a doctor. Without it, the page is still loading. */
  onToggle?: (doctor: PublicDoctor) => void;
  /** What opens under a doctor's card. */
  opened?: (doctor: PublicDoctor) => React.ReactNode;
}

/** The doctors' cards. What opens comes right after its card, and the grid draws it under the row. */
function Team({ catalog, doctors, nextFree = {}, openId, onToggle, opened }: TeamProps) {
  return (
    <ul className="team">
      {doctors.map((doctor) => {
        const picture = picturesOf(doctor.id)?.portrait;
        const open = doctor.id === openId;
        return (
          <Fragment key={doctor.id}>
            <li className={open ? "team-card is-open" : "team-card"}>
              <div className="team-picture" aria-hidden="true">
                {picture ? <img src={picture.src} alt="" width={picture.width} height={picture.height} loading="lazy" /> : initialsOf(doctor.fullName)}
              </div>
              <div className="team-words">
                <p className="team-specialty">{catalog.specialties.find((item) => item.id === doctor.specialtyId)?.name}</p>
                <h3>{doctor.fullName}</h3>
                <p>Speaks {new Intl.ListFormat("en-US").format(doctor.languages)}</p>
                <p>{roomOf(doctor)}</p>
                <p className="team-next">{nextFree[doctor.id] ? `Next free: ${nextFree[doctor.id]}` : "\u00a0"}</p>
                <button
                  id={`see-${doctor.id}`}
                  type="button"
                  className={open ? "btn btn-dark btn-small" : "btn btn-light btn-small"}
                  aria-expanded={open}
                  disabled={!onToggle}
                  onClick={() => onToggle?.(doctor)}
                >
                  {open ? "Hide times" : "See times"}
                  <span className="visually-hidden"> with {doctor.fullName}</span> <Icon name="down" />
                </button>
              </div>
            </li>
            {open ? <li className="team-open">{opened?.(doctor)}</li> : null}
          </Fragment>
        );
      })}
    </ul>
  );
}
