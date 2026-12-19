"use client";
/**
 * The pharmacy page: facts, product search, the basket, checkout and the assistant.
 * Every operation goes through the shared page object, so the visitor's own clicks and
 * the assistant's actions change the same state.
 */
import { AssistantSection, importPublicModule, usePageObject } from "@careroute/agent-kit/react";
import type { PharmacyPageModule } from "@/lib/pharmacy-page-types";
import type { PharmacyInfo, PublicProduct } from "@/server/pharmacy-types";
import { PharmacyView } from "./PharmacyView";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/pharmacy-page.js";

interface Props {
  info: PharmacyInfo;
  /** The catalog the server rendered, shown until the visitor searches. */
  initialProducts: PublicProduct[];
}

export function PharmacyApp({ info, initialProducts }: Props) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<PharmacyPageModule>(PAGE_MODULE_URL);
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
        <p className="tagline">Medicines and health products, ready for pickup or delivered to your door.</p>
      </header>
      <main id="main" className="layout">
        {error ? (
          <p role="alert" className="notice error">
            The ordering tools could not load. Please call {info.facts.phone}.
          </p>
        ) : page ? (
          <PharmacyView page={page} initialProducts={initialProducts} />
        ) : (
          <p role="status" className="notice">
            Loading the shop…
          </p>
        )}
        <AssistantSection
          heading="Ask the pharmacy"
          intro="Ask for a product, fill your basket and order for pickup or delivery, by typing or by voice. For advice on medicines, call the pharmacist."
          ready={page !== null}
        />
      </main>
      <footer className="site-footer">
        <p>
          {info.facts.name} · {info.facts.address} · {info.facts.phone}
        </p>
        <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real orders are placed.</p>
      </footer>
    </>
  );
}
