"use client";
/**
 * "My errand": the steps each service confirmed, in time order. The assistant records
 * them; the visitor can remove one from the list (which cancels nothing at the service),
 * and share a read-only copy with family (see src/lib/family-share.ts).
 */
import { useState } from "react";
import type { CarePageObject, PlanStep } from "@/lib/careroute-page-types";
import { calendarFile, downloadCalendar, type CalendarStep } from "@/lib/calendar";
import { familyLink } from "@/lib/family-share";
import { Icon, roleIcon } from "./Icon";

/** Props of {@link PlanCard}. */
export interface PlanCardProps {
  page: CarePageObject;
  plan: PlanStep[];
  /** What does not fit together, worked out by code (public/js/errand-rules.js). */
  conflicts: string[];
  todayLabel: string;
  /** Today's date, YYYY-MM-DD, stamped on a family link. */
  todayIso: string;
}

export function PlanCard({ page, plan, conflicts, todayLabel, todayIso }: PlanCardProps) {
  return (
    <section className="card" aria-labelledby="plan-heading">
      <div className="card-head">
        <h2 id="plan-heading">My errand</h2>
        {plan.length ? (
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
        </div>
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
                  <small>
                    {[step.roleTitle, step.whenLabel, step.place, step.code ? `Code ${step.code}` : ""].filter(Boolean).join(" · ")}
                  </small>
                </p>
                {step.verified ? (
                  <p className="verified">
                    <Icon name="shield" /> Verified: signed by {step.place || "the service"}
                  </p>
                ) : null}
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
              <span className={`status status-${step.status}`}>{step.status}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {plan.length ? (
        <>
          <AddToCalendar steps={plan.map((step) => ({ ...step, service: step.roleTitle }))} />
          <FamilyShare plan={plan} todayIso={todayIso} />
        </>
      ) : (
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
