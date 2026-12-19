"use client";
/**
 * The clinic page: the hero, booking, the assistant, reviews and what to know before
 * coming. Every operation goes through the shared page object, so the visitor's own
 * clicks and the assistant's actions change the same state.
 */
import { AssistantSection, importPublicModule, usePageObject } from "@careroute/agent-kit/react";
import { RevealWords, ScrollReveal } from "@careroute/agent-kit/scroll-reveal";
import { SiteNav } from "@careroute/agent-kit/site-nav";
import type { ClinicPageModule } from "@/lib/clinic-page-types";
import type { ClinicCatalog } from "@/server/clinic-types";
import { BeforeYouCome } from "./BeforeYouCome";
import { Hero } from "./Hero";
import { Figures, Reviews } from "./Reviews";
import { VisitPlanner } from "./VisitPlanner";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/clinic-page.js";

/** The page's sections, in order. */
const SECTIONS = [
  { href: "#book", label: "Book" },
  { href: "#assistant", label: "Assistant" },
  { href: "#reviews", label: "Patients" },
  { href: "#visit", label: "Before you come" },
];

/** The clinic's mark, a medical cross, and its name. */
function Brand() {
  return (
    <a className="brand" href="#main">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#0b5f8a" />
        <path d="M16 8.500v15M8.500 16h15" fill="none" stroke="#ffffff" strokeWidth="4.500" strokeLinecap="round" />
      </svg>
      <span>
        Riverbend <span className="brand-rest">Health Clinic</span>
      </span>
    </a>
  );
}

export function ClinicApp({ catalog }: { catalog: ClinicCatalog }) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<ClinicPageModule>(PAGE_MODULE_URL);
    return module.App.ready(catalog);
  });

  return (
    <>
      <SiteNav brand={<Brand />} sections={SECTIONS} ask="Ask the clinic" />
      <ScrollReveal />
      <main id="main">
        <Hero />
        <Figures />

        <section id="book" className="section wrap" aria-labelledby="book-heading">
          <p className="label">Book an appointment</p>
          <h2 id="book-heading">
            <RevealWords>Three choices and you are done.</RevealWords>
          </h2>
          {error ? (
            <p role="alert" className="form-error">
              The booking tools could not load. Please call {catalog.facts.phone}.
            </p>
          ) : page ? (
            <VisitPlanner page={page} />
          ) : (
            <p role="status" className="empty">
              Loading appointment tools…
            </p>
          )}
        </section>

        <section className="wrap board" aria-label="Clinic assistant">
          <AssistantSection
            heading="Ask the clinic"
            intro="Try “a heart doctor on Tuesday morning, in a step-free room”. Type or speak."
            note="Your messages go to the AI provider you choose. Nothing is booked without your yes."
            ready={page !== null}
          />
        </section>

        <Reviews />
        <BeforeYouCome facts={catalog.facts} />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Brand />
          <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real appointments are made.</p>
        </div>
      </footer>
    </>
  );
}
