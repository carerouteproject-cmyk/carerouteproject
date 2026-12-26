"use client";
/**
 * "My errand": the steps each service confirmed, in time order. The assistant records
 * them; the visitor can remove one from the list (which cancels nothing at the service),
 * and share a read-only copy with family (see src/lib/family-share.ts).
 */
import { useState } from "react";
import type { CarePageObject, MissingPart, PlanStep, Repair } from "@/lib/careroute-page-types";
import { calendarFile, downloadCalendar, type CalendarStep } from "@/lib/calendar";
import { familyLink } from "@/lib/family-share";
import { Icon, roleIcon } from "./Icon";

/** Props of {@link PlanCard}. */
export interface PlanCardProps {
  page: CarePageObject;
  plan: PlanStep[];
  /** What does not fit together, worked out by code (public/js/errand-rules.js). */
  conflicts: string[];
  /** The moves that would make it fit. */
  repairs: Repair[];
  /** What the visitor asked for and no service has booked. */
  missing: MissingPart[];
  todayLabel: string;
  /** Today's date, YYYY-MM-DD, stamped on a family link. */
  todayIso: string;
}

export function PlanCard({ page, plan, conflicts, repairs, missing, todayLabel, todayIso }: PlanCardProps) {
  return (
    <section className="card" aria-labelledby="plan-heading">
      <div className="card-head">
        <h2 id="plan-heading">My errand</h2>
        {plan.length || missing.length ? (
          <button type="button" className="link-button" onClick={() => page.clearPlan()}>
            Clear list
          </button>
        ) : null}
      </div>
      <p className="card-sub">Today is {todayLabel}.</p>
      {conflicts.length ? (
        <div className="conflicts" role="status">
          <strong>Check these times</strong>
          <ul>
            {conflicts.map((conflict) => (
              <li key={conflict}>{conflict}</li>
            ))}
          </ul>
          {repairs
            .filter((repair) => plan.find((step) => step.id === repair.stepId)?.changeUrl)
            .map((repair) => (
              <button key={repair.label} type="button" className="btn btn-dark btn-small" onClick={() => page.openRepair(repair)}>
                {repair.label}
              </button>
            ))}
        </div>
      ) : null}
      {missing.length ? (
        <ul className="list missing" aria-label="Not booked yet">
          {missing.map(({ role, name, book, ask }) => (
            <li key={role} className="step-row">
              <Icon name={roleIcon(role)} boxed />
              <div>
                <p>
                  <strong>{name}</strong>
                </p>
              </div>
              <span className="status status-missing">Not booked yet</span>
              <div className="missing-actions">
                <button type="button" className="btn btn-dark btn-small" onClick={() => page.askAssistant(ask)}>
                  {book}
                </button>
                <button type="button" className="link-button" onClick={() => page.dropWant(role)}>
                  I don&apos;t need it<span className="visually-hidden">: {name}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {plan.length ? (
        <ol className="timeline" aria-live="polite">
          {plan.map((step) => (
            <li key={step.id} className="step-row">
              <Icon name={roleIcon(step.role)} boxed />
              <div>
                <p>
                  <strong>{step.title}</strong>
                </p>
                <p>
                  {step.whenLabel}
                </p>
                <p>
                  <small>{[step.place || step.roleTitle, step.code ? `Code ${step.code}` : ""].filter(Boolean).join(" · ")}</small>
                </p>
                <p className="step-marks">
                  <span className={`status status-${step.status}`}>{step.status}</span>
                  {step.verified ? (
                    <span className="verified">
                      <Icon name="shield" /> Verified<span className="visually-hidden">: signed by {step.by || step.roleTitle}</span>
                    </span>
                  ) : null}
                </p>
                {step.kind === "appointment" && step.site?.includes("clinic") ? (
                  <p>
                    <a className="link-button" href={`${step.site}staff#code=${step.code}`} target="_blank">
                      See it at the clinic&apos;s front desk (demo)
                    </a>
                  </p>
                ) : null}
                {step.note ? (
                  <p>
                    <small>{step.note}</small>
                  </p>
                ) : null}
                <button type="button" className="link-button" onClick={() => page.removeStep(step.id)}>
                  Remove from list<span className="visually-hidden">: {step.title}</span>
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {plan.length ? (
        <>
          <AddToCalendar steps={plan.map((step) => ({ ...step, service: step.roleTitle }))} />
          <FamilyShare plan={plan} todayIso={todayIso} />
        </>
      ) : missing.length ? null : (
        <p className="empty">Nothing planned yet. Tell the assistant what you need, by voice or by typing.</p>
      )}
    </section>
  );
}

/**
 * "Add to calendar": downloads an .ics file with each timed step (src/lib/calendar.ts).
 * Shared with the family page.
 */
export function AddToCalendar({ steps }: { steps: CalendarStep[] }) {
  const [status, setStatus] = useState("");
  const file = calendarFile(steps);
  if (!file) {
    return null;
  }
  return (
    <div className="add-calendar">
      <button
        type="button"
        className="link-button"
        onClick={() => {
          downloadCalendar(calendarFile(steps), "careroute-errand.ics");
          setStatus("Downloaded. Open the file to add the times to your calendar.");
        }}
      >
        Add to calendar
      </button>
      <p role="status" className="card-sub">
        {status}
      </p>
    </div>
  );
}

/**
 * "Share with family": makes a link with the errand's times and codes, then offers the
 * device's share sheet or copies it. The link is the copy: nothing is uploaded.
 */
function FamilyShare({ plan, todayIso }: { plan: PlanStep[]; todayIso: string }) {
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");

  async function share() {
    const made = familyLink(plan, window.location.origin, todayIso.slice(0, 10));
    setLink(made);
    try {
      if (navigator.share) {
        await navigator.share({ title: "My errand", text: "My appointments and bookings, from CareRoute:", url: made });
        setStatus("Shared.");
        return;
      }
      await navigator.clipboard.writeText(made);
      setStatus("Link copied. Paste it in a message to your family.");
    } catch {
      // The visitor closed the share sheet, or copying is not allowed: the link is shown below.
      setStatus("Copy the link below and send it to your family.");
    }
  }

  return (
    <div className="family-share">
      <button type="button" className="link-button" onClick={share}>
        Share with family
      </button>
      <p className="card-sub">
        Makes a link with each step&apos;s time, place and code, nothing else. Anyone with the link can see them; CareRoute keeps no copy.
      </p>
      {link ? (
        <>
          <label className="visually-hidden" htmlFor="family-link">
            Family link
          </label>
          <input id="family-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
        </>
      ) : null}
      <p role="status" className="card-sub">
        {status}
      </p>
    </div>
  );
}
