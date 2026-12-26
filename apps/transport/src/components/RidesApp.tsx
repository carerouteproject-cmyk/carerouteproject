"use client";
/**
 * The rides page: the hero, the trip on the map, the vehicles with their prices, the
 * assistant, reviews and what to know before riding. Every operation goes through the
 * shared page object, so the visitor's own clicks and the assistant's actions change the
 * same state.
 */
import { Facts, PhoneLink } from "@careroute/agent-kit/partner-page";
import { AssistantSection, importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import { ScrollReveal } from "@careroute/agent-kit/scroll-reveal";
import { SiteNav } from "@careroute/agent-kit/site-nav";
import type { RidesPage, RidesPageModule, Trip } from "@/lib/rides-page-types";
import type { RidesInfo } from "@/server/rides-types";
import { useEffect, useState } from "react";
import { readPartnerRide, reportPartnerBooking } from "@/lib/partner-booking";
import { Hero } from "./Hero";
import { RidesFigures, RidesReviews } from "./Reviews";
import { TripPlanner } from "./TripPlanner";
import { Vehicles } from "./Vehicles";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/rides-page.js";

/** The page's sections, in order. The assistant has its own button beside them. */
const SECTIONS = [
  { href: "#ride", label: "Plan a ride" },
  { href: "#vehicles", label: "Vehicles" },
  { href: "#reviews", label: "Passengers" },
  { href: "#visit", label: "Before you ride" },
];

/** What the page shows while its page object loads. */
const LOADING = {
  trip: { fromZone: null, toZone: null, date: "", time: "10:00", timeMeans: "pickup", passengers: 1 } as Trip,
  options: [],
  chosenId: null,
  lastRide: null,
};

/** The vehicle that drives the map until the visitor chooses one. */
const FIRST_VEHICLE = "accessible-van";

/** The service's mark, a road that bends like the river, and its name. */
function Brand() {
  return (
    <a className="brand" href="#main">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#7a2d45" />
        <path d="M10 24.500c0-9 12-8 12-17" fill="none" stroke="#ffffff" strokeWidth="4.500" strokeLinecap="round" />
        <path d="M10 24.500c0-9 12-8 12-17" fill="none" stroke="#7a2d45" strokeWidth="1" strokeDasharray="2.200 2.600" />
      </svg>
      <span>
        <span className="brand-city">Riverbend </span>Rides
      </span>
    </a>
  );
}

/** The trip and the vehicles, which need the page object. */
function Booking({ info, page }: { info: RidesInfo; page: RidesPage | null }) {
  return page ? <LiveBooking page={page} /> : <BookingView info={info} page={null} {...LOADING} />;
}

function LiveBooking({ page }: { page: RidesPage }) {
  const snapshot = usePageSnapshot(page);
  // A partner site's booking, when this page runs inside the Rides booking window.
  const [partner] = useState(readPartnerRide);
  const [rideBefore] = useState(snapshot.lastRide);

  // Plan the partner's trip with its vehicle open, so the form is ready to fill.
  useEffect(() => {
    if (!partner) return;
    void page.planTrip(partner.trip, partner.rideTypeId).then(() =>
      requestAnimationFrame(() => document.querySelector("#vehicles .opened, .team-open")?.scrollIntoView({ block: "start" })),
    );
  }, [page, partner]);

  // Once booked here, the window returns the code to the partner's assistant.
  useEffect(() => {
    if (partner && snapshot.lastRide && snapshot.lastRide !== rideBefore) reportPartnerBooking(snapshot.lastRide);
  }, [partner, snapshot.lastRide, rideBefore]);

  return <BookingView page={page} partner={partner} {...snapshot} />;
}

function BookingView({ info, page, trip, options, chosenId, lastRide, partner = null }: Parameters<typeof Vehicles>[0]) {
  return (
    <>
      <TripPlanner info={info} page={page} trip={trip} options={options} rideTypeId={chosenId ?? FIRST_VEHICLE} />
      <Vehicles info={info} page={page} trip={trip} options={options} chosenId={chosenId} lastRide={lastRide} partner={partner} />
    </>
  );
}

export function RidesApp({ info }: { info: RidesInfo }) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<RidesPageModule>(PAGE_MODULE_URL);
    return module.App.ready(info);
  });
  const { facts } = info;

  return (
    <>
      <SiteNav brand={<Brand />} sections={SECTIONS} ask="Ask Rides" />
      <ScrollReveal />
      <main id="main">
        <Hero />
        <RidesFigures />
        {error ? (
          <p role="alert" className="wrap form-error">
            The booking tools could not load. Please call {facts.phone}.
          </p>
        ) : null}
        <Booking info={info} page={page} />

        <section className="wrap board board-small" aria-label="Rides assistant">
          <AssistantSection
            heading="Ask Rides"
            intro="Ask about our rides, or let it find you one. Type or speak."
            note="Nothing is booked without your yes. With the free AI, your messages pass through our server to an AI provider; we do not store them, and the chat goes when you close this tab. With your own key they go straight to your provider, and the chat stays in this browser."
            ready={page !== null}
          />
        </section>

        <RidesReviews />
        <Facts
          label="Before you ride"
          heading="No surprises on the day."
          facts={[
            { icon: "clock", title: "Hours", text: facts.serviceHours },
            { icon: "car", title: "On the day", text: facts.pickupAdvice },
            { icon: "phone", title: "Phone", text: <PhoneLink phone={facts.phone} /> },
            { icon: "wheelchair", title: "Accessibility", text: facts.accessibility, wide: true },
            { icon: "map", title: "Where we drive", text: facts.serviceArea },
          ]}
        />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Brand />
          <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real rides are made.</p>
        </div>
      </footer>
    </>
  );
}
