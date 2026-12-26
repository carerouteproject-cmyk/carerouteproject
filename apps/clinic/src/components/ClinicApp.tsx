"use client";
/**
 * The clinic page: the hero, the doctors and their free times, the assistant, reviews and what to know before
 * coming. Every operation goes through the shared page object, so the visitor's own
 * clicks and the assistant's actions change the same state.
 */
import { AssistantSection, importPublicModule, usePageObject } from "@careroute/agent-kit/react";
import { ScrollReveal } from "@careroute/agent-kit/scroll-reveal";
import { SiteNav } from "@careroute/agent-kit/site-nav";
import type { ClinicPageModule } from "@/lib/clinic-page-types";
import type { ClinicCatalog } from "@/server/clinic-types";
import { BeforeYouCome } from "./BeforeYouCome";
import { Doctors } from "./Doctors";
import { Hero } from "./Hero";
import { ClinicFigures, ClinicReviews } from "./Reviews";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/clinic-page.js";

/** The page's sections, in order. The assistant has its own button beside them. */
const SECTIONS = [
  { href: "#doctors", label: "Doctors" },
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
        <span className="brand-city">Riverbend </span>Health Clinic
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
        <ClinicFigures />
        <Doctors catalog={catalog} page={page} failed={Boolean(error)} />

        <section className="wrap board board-small" aria-label="Clinic assistant">
          <AssistantSection
            heading="Ask the clinic"
            intro="Ask about our doctors, or let it find you a time. Type or speak."
            note="Nothing is booked without your yes. With the free AI, your messages pass through our server to an AI provider; we do not store them, and the chat goes when you close this tab. With your own key they go straight to your provider, and the chat stays in this browser."
            ready={page !== null}
          />
        </section>

        <ClinicReviews />
        <BeforeYouCome facts={catalog.facts} />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Brand />
          <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real appointments are made.</p>
          <p>
            <a href="/staff">Staff view (demo): see bookings arrive at the front desk</a>
          </p>
        </div>
      </footer>
    </>
  );
}
