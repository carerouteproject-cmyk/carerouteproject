"use client";
/**
 * "My errand": the steps each service confirmed, in time order. The assistant records
 * them; the visitor can remove one from the list (which cancels nothing at the service).
 */
import type { CarePageObject, PlanStep } from "@/lib/careroute-page-types";

/** An icon for each role, purely decorative. */
const ROLE_ICONS: Record<string, string> = {
  health_care: "🩺",
  transport: "🚐",
  pharmacy: "💊",
  other_service: "🧩",
};

/** Props of {@link PlanCard}. */
export interface PlanCardProps {
  page: CarePageObject;
  plan: PlanStep[];
  todayLabel: string;
}

export function PlanCard({ page, plan, todayLabel }: PlanCardProps) {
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
      {plan.length ? (
        <ol className="timeline" aria-live="polite">
          {plan.map((step) => (
            <li key={step.id} className="step-row">
              <span className="step-icon" aria-hidden="true">
                {ROLE_ICONS[step.role] || "•"}
              </span>
              <div>
                <p>
                  <strong>{step.title}</strong>
                </p>
                <p>
                  <small>
                    {[step.roleTitle, step.whenLabel, step.place, step.code ? `Code ${step.code}` : ""].filter(Boolean).join(" · ")}
                  </small>
                </p>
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
      ) : (
        <p className="empty">Nothing planned yet. Tell the assistant what you need, by voice or by typing.</p>
      )}
    </section>
  );
}
