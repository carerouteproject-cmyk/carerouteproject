"use client";
/**
 * The shared errand, read from the link's fragment in the browser.
 */
import { useEffect, useState } from "react";
import { readFamilyLink, type SharedPlan } from "@/lib/family-share";
import { Icon, roleIcon } from "./Icon";
import { AddToCalendar } from "./PlanCard";

export function FamilyPlan() {
  // undefined while reading the link, null when it holds no plan.
  const [plan, setPlan] = useState<SharedPlan | null | undefined>(undefined);

  useEffect(() => {
    const read = () => setPlan(readFamilyLink(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (plan === undefined) {
    return <p className="empty">Opening the shared errand…</p>;
  }
  if (!plan || !plan.steps.length) {
    return (
      <section className="card family-card">
        <h1>No errand in this link</h1>
        <p>The link may be cut short. Ask for it again: it is made in CareRoute, under My errand, with Share with family.</p>
      </section>
    );
  }
  const sharedOn = plan.sharedOn
    ? new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${plan.sharedOn}T12:00:00Z`))
    : "";
  return (
    <section className="card family-card" aria-labelledby="family-heading">
      <h1 id="family-heading">
        A shared <span className="highlight">errand</span>
      </h1>
      <p>
        Someone shared their appointments and bookings with you{sharedOn ? ` on ${sharedOn}` : ""}. This is a copy from that day: it
        does not update. To change or cancel anything, they use the code with the service.
      </p>
      <ol className="timeline">
        {plan.steps.map((step, index) => (
          <li key={index} className="step-row">
            <Icon name={roleIcon(step.role)} boxed />
            <div>
              <p>
                <strong>{step.title || step.service}</strong>
              </p>
              <p>{[step.service, step.when, step.place].filter(Boolean).join(" · ")}</p>
              {step.code ? (
                <p className="family-code">
                  Code <strong>{step.code}</strong>
                </p>
              ) : null}
            </div>
            <span className={`status status-${step.status}`}>{step.status}</span>
          </li>
        ))}
      </ol>
      <AddToCalendar steps={plan.steps} />
      <p className="card-sub">CareRoute keeps no copy: everything on this page is in the link itself.</p>
    </section>
  );
}
