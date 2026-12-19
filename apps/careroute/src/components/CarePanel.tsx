"use client";
/**
 * The assistant (chat and voice) beside three tabs: the errand plan, the connected
 * services and the visitor's profile. Every operation goes through the shared page
 * object, so the tabs and the assistant change the same state.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AssistantSection, importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import type { CarePageModule, CarePageObject } from "@/lib/careroute-page-types";
import { AgentRoute } from "./AgentRoute";
import { PlanCard } from "./PlanCard";
import { ProfileCard } from "./ProfileCard";
import { ServicesCard } from "./ServicesCard";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/careroute-page.js";

/** The tabs. Each id is also a link target, such as #services. */
const TABS = [
  { id: "errand", label: "Errand" },
  { id: "services", label: "Services" },
  { id: "about-me", label: "About me" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function CarePanel() {
  const [needs, setNeeds] = useState<CarePageModule["NEEDS"]>([]);
  const { page, error } = usePageObject(async () => {
    const pageModule = await importPublicModule<CarePageModule>(PAGE_MODULE_URL);
    setNeeds(pageModule.NEEDS);
    return pageModule.App.ready();
  });

  return (
    <section className="wrap board" aria-label="CareRoute assistant">
      <AssistantSection
        heading="Your assistant"
        intro="Try “a heart doctor next week, a wheelchair van there and my pills delivered”."
        note="Your messages go to the AI provider you choose. Nothing is booked without your yes."
        ready={page !== null}
        agents={page ? <LiveAgents page={page} /> : null}
      />
      <div className="side">
        {error ? (
          <p role="alert">The panel could not load. Please reload the page.</p>
        ) : page ? (
          <PanelTabs page={page} needs={needs} />
        ) : (
          <p role="status">Loading your services…</p>
        )}
      </div>
    </section>
  );
}

/** The agents' route, subscribed to the page object. */
function LiveAgents({ page }: { page: CarePageObject }) {
  return <AgentRoute services={usePageSnapshot(page).services} />;
}

/** The tabs and their panels, subscribed to the page object. */
function PanelTabs({ page, needs }: { page: CarePageObject; needs: CarePageModule["NEEDS"] }) {
  const snapshot = usePageSnapshot(page);
  const [active, setActive] = useState<TabId>("errand");
  const buttons = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const steps = snapshot.plan.length;
  const knownSteps = useRef(steps);

  // Links such as "Connect a website" (#services) open their tab.
  useEffect(() => {
    const open = (hash: string) => {
      const tab = TABS.find(({ id }) => hash === `#${id}`);
      if (!tab) return;
      setActive(tab.id);
      document.querySelector(".side")?.scrollIntoView({ block: "start" });
    };
    const onHash = () => open(location.hash);
    // A second click on the same link does not change the hash.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href^='#']") : null;
      if (link && link.getAttribute("href") === location.hash) open(location.hash);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // A step the assistant has just recorded brings its list to the front.
  useEffect(() => {
    if (steps > knownSteps.current) setActive("errand");
    knownSteps.current = steps;
  }, [steps]);

  /** Arrow keys, Home and End move between tabs. */
  function onKeyDown(event: KeyboardEvent) {
    const index = TABS.findIndex(({ id }) => id === active);
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1 + TABS.length, Home: 0, End: TABS.length - 1 }[event.key];
    const tab = target === undefined ? undefined : TABS[target % TABS.length];
    if (!tab) return;
    event.preventDefault();
    setActive(tab.id);
    buttons.current[tab.id]?.focus();
  }

  const panels: Record<TabId, ReactNode> = {
    errand: <PlanCard page={page} plan={snapshot.plan} todayLabel={snapshot.today.label} />,
    services: <ServicesCard page={page} services={snapshot.services} />,
    "about-me": <ProfileCard page={page} profile={snapshot.profile} needs={needs} />,
  };

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Your errand, services and profile" data-active={active}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[tab.id] = element;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={tab.id}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={onKeyDown}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {TABS.map((tab) => (
        <div key={tab.id} id={tab.id} role="tabpanel" aria-labelledby={`tab-${tab.id}`} hidden={active !== tab.id}>
          {panels[tab.id]}
        </div>
      ))}
    </>
  );
}
