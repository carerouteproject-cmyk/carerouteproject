"use client";
/**
 * The clinic page: facts, the search form, the results panel, the booking form and the
 * assistant. Every operation goes through the shared page object, so the visitor's own
 * clicks and the assistant's actions change the same state.
 */
import { AssistantSection, importPublicModule, usePageObject } from "@careroute/agent-kit/react";
import type { ClinicPageModule } from "@/lib/clinic-page-types";
import type { ClinicCatalog } from "@/server/clinic-types";
import { ClinicView } from "./ClinicView";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/clinic-page.js";

export function ClinicApp({ catalog }: { catalog: ClinicCatalog }) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<ClinicPageModule>(PAGE_MODULE_URL);
    return module.App.ready(catalog);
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
        <p className="brand">{catalog.facts.name}</p>
        <p className="tagline">Appointments made simple, with step-free access throughout.</p>
      </header>
      <main id="main" className="layout">
        {error ? (
          <p role="alert" className="notice error">
            The booking tools could not load. Please call {catalog.facts.phone}.
          </p>
        ) : page ? (
          <ClinicView page={page} />
        ) : (
          <p role="status" className="notice">
            Loading appointment tools…
          </p>
        )}
        <AssistantSection
          heading="Ask the clinic"
          intro="Ask about doctors and accessibility, find a time that suits you, and book it, by typing or by voice."
          ready={page !== null}
        />
      </main>
      <footer className="site-footer">
        <p>
          {catalog.facts.name} · {catalog.facts.address} · {catalog.facts.phone}
        </p>
        <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real appointments are made.</p>
      </footer>
    </>
  );
}
