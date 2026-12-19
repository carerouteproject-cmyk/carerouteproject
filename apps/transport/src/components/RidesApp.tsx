"use client";
/**
 * The rides page: facts, the quote form, the quote panel, the booking form and the
 * assistant. Every operation goes through the shared page object, so the visitor's own
 * clicks and the assistant's actions change the same state.
 */
import { AssistantSection, importPublicModule, usePageObject } from "@careroute/agent-kit/react";
import type { RidesPageModule } from "@/lib/rides-page-types";
import type { RidesInfo } from "@/server/rides-types";
import { RidesView } from "./RidesView";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/rides-page.js";

export function RidesApp({ info }: { info: RidesInfo }) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<RidesPageModule>(PAGE_MODULE_URL);
    return module.App.ready(info);
  });

  return (
    <>
      <header className="site-header">
        {/* First stop for the keyboard and screen readers: the accessibility layer
            (careroute-a11y.js) turns voice mode on and off from any [data-voice-toggle]. */}
        <button
          type="button"
          className="voice-mode-toggle"
          data-voice-toggle=""
          aria-pressed="false"
          title="The assistant reads everything aloud and listens after each answer. Shortcut: Alt+V."
        >
          <span aria-hidden="true">🎧</span> Voice mode
        </button>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <p className="brand">{info.facts.name}</p>
        <p className="tagline">Rides across Riverbend, with wheelchair-accessible vans and drivers who help.</p>
      </header>
      <main id="main" className="layout">
        {error ? (
          <p role="alert" className="notice error">
            The booking tools could not load. Please call {info.facts.phone}.
          </p>
        ) : page ? (
          <RidesView page={page} />
        ) : (
          <p role="status" className="notice">
            Loading ride tools…
          </p>
        )}
        <AssistantSection
          heading="Ask Riverbend Rides"
          intro="Ask which vehicle suits you, get a fixed price and book a ride, by typing or by voice."
          ready={page !== null}
        />
      </main>
      <footer className="site-footer">
        <p>
          {info.facts.name} · {info.facts.phone}
        </p>
        <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real rides are booked.</p>
      </footer>
    </>
  );
}
