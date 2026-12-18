"use client";
/**
 * The top of CareRoute's single page: a short introduction, then the assistant (chat and
 * voice) on the left; the errand plan,
 * the visitor's profile and the connected services on the right. Every operation goes
 * through the shared page object, so the panel and the assistant change the same state.
 */
import { useState } from "react";
import { AssistantSection, importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import type { CarePageModule, CarePageObject } from "@/lib/careroute-page-types";
import { DisplaySettings } from "./DisplaySettings";
import { PlanCard } from "./PlanCard";
import { ProfileCard } from "./ProfileCard";
import { ServicesCard } from "./ServicesCard";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/careroute-page.js";

export function CarePanel() {
  const [needs, setNeeds] = useState<CarePageModule["NEEDS"]>([]);
  const { page, error } = usePageObject(async () => {
    const pageModule = await importPublicModule<CarePageModule>(PAGE_MODULE_URL);
    setNeeds(pageModule.NEEDS);
    return pageModule.App.ready();
  });

  return (
    <section id="assistant" className="panel" aria-label="CareRoute assistant">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Built on the Open Agentic Web</p>
          <h1>
            One errand. <span className="soft">Many websites.</span> <span className="highlight">Just ask.</span>
          </h1>
          <p>
            Tell CareRoute what you need, by voice or by typing. It books the doctor, a ride that gets you there on time and
            your medicine, asking you before every step.
          </p>
        </div>
        <DisplaySettings />
      </div>
      <div className="panel-grid">
        <AssistantSection
          heading="Your assistant"
          intro="Say or type what you need, such as “a heart doctor next week, a wheelchair van there and my pills delivered”."
          ready={page !== null}
        />
        <div>
          {error ? (
            <p role="alert" className="card">
              The panel could not load. Please reload the page.
            </p>
          ) : page ? (
            <PanelCards page={page} needs={needs} />
          ) : (
            <p role="status" className="card">
              Loading your services…
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/** The right-hand cards, subscribed to the page object. */
function PanelCards({ page, needs }: { page: CarePageObject; needs: CarePageModule["NEEDS"] }) {
  const snapshot = usePageSnapshot(page);
  return (
    <>
      <PlanCard page={page} plan={snapshot.plan} todayLabel={snapshot.today.label} />
      <ServicesCard page={page} services={snapshot.services} />
      <ProfileCard page={page} profile={snapshot.profile} needs={needs} />
    </>
  );
}
