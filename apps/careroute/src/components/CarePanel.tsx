"use client";
/**
 * The assistant (chat and voice). Three buttons beside its heading open a drawer with the
 * errand plan, the connected services or the visitor's profile. Every operation goes
 * through the shared page object, so the drawer and the assistant change the same state.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AssistantSection, importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import type { CarePageModule, CarePageObject } from "@/lib/careroute-page-types";
import { AgentRoute } from "./AgentRoute";
import { Icon } from "./Icon";
import { PlanCard } from "./PlanCard";
import { ProfileCard } from "./ProfileCard";
import { ServicesCard } from "./ServicesCard";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/careroute-page.js";

/** The drawer's views. Each id is also a link target, such as #services. */
const VIEWS = [
  { id: "errand", label: "Errand" },
  { id: "services", label: "Services" },
  { id: "about-me", label: "About me" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

export function CarePanel() {
  const [needs, setNeeds] = useState<CarePageModule["NEEDS"]>([]);
  const [open, setOpen] = useState<ViewId | null>(null);
  const drawer = useRef<HTMLDivElement>(null);
  /** True when the visitor, not the assistant, opened the drawer: only then the keyboard moves. */
  const moveFocus = useRef(false);
  const { page, error } = usePageObject(async () => {
    const pageModule = await importPublicModule<CarePageModule>(PAGE_MODULE_URL);
    setNeeds(pageModule.NEEDS);
    return pageModule.App.ready();
  });

  // Links such as "Connect a website" (#services) open their view.
  useEffect(() => {
    const follow = (hash: string) => {
      const view = VIEWS.find(({ id }) => hash === `#${id}`);
      if (!view) return;
      setOpen(view.id);
      document.querySelector(".board")?.scrollIntoView({ block: "start" });
    };
    const onHash = () => follow(location.hash);
    // A second click on the same link does not change the hash.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href^='#']") : null;
      if (link && link.getAttribute("href") === location.hash) follow(location.hash);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  useEffect(() => {
    if (open && moveFocus.current) drawer.current?.focus({ preventScroll: true });
    moveFocus.current = false;
  }, [open]);

  /** Open a view and move the keyboard to it, or close it if it is the open one. */
  function toggle(view: ViewId) {
    const next = open === view ? null : view;
    setOpen(next);
    moveFocus.current = next !== null;
  }

  /** Close the drawer and return to the button that opened it. */
  function close() {
    document.querySelector<HTMLButtonElement>(`#open-${open}`)?.focus({ preventScroll: true });
    setOpen(null);
  }

  // The panel grows into place the first time it scrolls into view.
  const board = useRef<HTMLElement>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const element = board.current;
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    setWaiting(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setWaiting(false);
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="road" aria-hidden="true" />
      <section className="wrap board" ref={board} aria-label="CareRoute assistant" data-open={open !== null} data-waiting={waiting}>
        <AssistantSection
          heading="Your assistant"
          intro="Try “a heart doctor next week, a wheelchair van there and my pills delivered”."
          note="Your messages go to the AI provider you choose. Nothing is booked without your yes."
          ready={page !== null}
          actions={
            <div className="views">
              {VIEWS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  id={`open-${id}`}
                  aria-expanded={open === id}
                  aria-controls="drawer"
                  onClick={() => toggle(id)}
                >
                  {label}
                  {id === "errand" && page ? <StepCount page={page} onNewStep={() => setOpen("errand")} /> : null}
                </button>
              ))}
            </div>
          }
          aside={
            <Drawer ref={drawer} open={open} onClose={close}>
              {error ? (
                <p role="alert">The panel could not load. Please reload the page.</p>
              ) : page ? (
                (view) => <View id={view} page={page} needs={needs} />
              ) : (
                <p role="status">Loading your services…</p>
              )}
            </Drawer>
          }
          agents={page ? <LiveAgents page={page} /> : null}
        />
      </section>
    </>
  );
}

/** How many steps the errand has. A step the assistant has just recorded opens the list. */
function StepCount({ page, onNewStep }: { page: CarePageObject; onNewStep: () => void }) {
  const steps = usePageSnapshot(page).plan.length;
  const known = useRef(steps);
  useEffect(() => {
    if (steps > known.current) onNewStep();
    known.current = steps;
    // Only a change in the number of steps matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);
  if (!steps) return null;
  return (
    <span className="view-count" key={steps}>
      {steps}
      <span className="visually-hidden"> {steps === 1 ? "step" : "steps"}</span>
    </span>
  );
}

/** Props of {@link Drawer}. */
interface DrawerProps {
  ref: RefObject<HTMLDivElement | null>;
  open: ViewId | null;
  onClose: () => void;
  /** The content, or a function that draws a view. */
  children: ReactNode | ((view: ViewId) => ReactNode);
}

/** The panel that slides open beside the chat, or above it on a small screen. */
function Drawer({ ref, open, onClose, children }: DrawerProps) {
  // The last view stays drawn while the drawer closes.
  const [shown, setShown] = useState<ViewId>("errand");
  if (open && open !== shown) setShown(open);
  return (
    <div
      id="drawer"
      className="side"
      ref={ref}
      role="region"
      aria-labelledby={`open-${shown}`}
      tabIndex={-1}
      inert={!open}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="side-scroll">
        <div className="side-body" key={shown}>
          <button type="button" className="side-close" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
          {typeof children === "function" ? children(shown) : children}
        </div>
      </div>
    </div>
  );
}

/** One view of the drawer, subscribed to the page object. */
function View({ id, page, needs }: { id: ViewId; page: CarePageObject; needs: CarePageModule["NEEDS"] }) {
  const snapshot = usePageSnapshot(page);
  if (id === "services") return <ServicesCard page={page} services={snapshot.services} />;
  if (id === "about-me") return <ProfileCard page={page} profile={snapshot.profile} needs={needs} />;
  return <PlanCard page={page} plan={snapshot.plan} todayLabel={snapshot.today.label} />;
}

/** The agents' route, subscribed to the page object. */
function LiveAgents({ page }: { page: CarePageObject }) {
  return <AgentRoute services={usePageSnapshot(page).services} />;
}
