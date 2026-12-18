/**
 * / — CareRoute's single page. The assistant comes first, with no sign-in, so the
 * conformance check and every visitor find it at the site's main address. How it works,
 * openness, accessibility and privacy follow below it. /app redirects here.
 */
import type { Metadata } from "next";
import { CarePanel } from "@/components/CarePanel";
import { SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "CareRoute — your assistant",
};

/** Kinds of sites CareRoute can work with. */
const SITE_KINDS = ["Clinics", "Hospitals", "Ride services", "Pharmacies", "Groceries", "Home care", "Community centers", "Any agentic website"];

export default function HomePage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <CarePanel />

        <div className="band">
          <section id="how" className="section" aria-labelledby="how-heading">
            <div className="section-head">
              <p className="eyebrow">How it works</p>
              <h2 id="how-heading" className="headline">
                From one sentence <span className="soft">to a finished errand.</span>
              </h2>
              <p>Each website keeps its own assistant and its own rules. CareRoute asks them, in the right order, for you.</p>
            </div>
            <div className="bento">
              <article className="tile tile-dark">
                <span className="tile-num">1</span>
                <h3>Say what you need</h3>
                <p>
                  Speak or type in plain words. CareRoute remembers what helps you, like a wheelchair or a companion, and
                  plans around it.
                </p>
              </article>
              <article className="tile">
                <span className="tile-num">2</span>
                <h3>It asks each site</h3>
                <p>The clinic for free times, the ride service for a van that arrives early, the pharmacy for delivery.</p>
              </article>
              <article className="tile">
                <span className="tile-num">3</span>
                <h3>You approve</h3>
                <p>A card asks before CareRoute contacts any site, and each site asks before it books.</p>
              </article>
              <article className="tile tile-dark">
                <span className="tile-num">4</span>
                <h3>One clear plan</h3>
                <p>Times, places and booking codes in one list, read aloud if you like, with large text and high contrast.</p>
              </article>
            </div>
          </section>
        </div>

        <section id="any-site" className="section" aria-labelledby="any-heading">
          <div className="section-head">
            <p className="eyebrow">Works with any website</p>
            <h2 id="any-heading" className="headline">
              Not a closed app. <span className="highlight">An open network.</span>
            </h2>
            <p>
              Any site that publishes an agent with the Open Agentic Web standard can join your errand. Paste its address in
              “Connected services” and CareRoute can talk to it. No integration work, no partnership deal.
            </p>
          </div>
          <ul className="chips" aria-label="Kinds of sites">
            {SITE_KINDS.map((kind) => (
              <li key={kind}>{kind}</li>
            ))}
          </ul>
        </section>

        <div className="band">
          <section id="access" className="section" aria-labelledby="access-heading">
            <div className="section-head">
              <p className="eyebrow">Accessibility first</p>
              <h2 id="access-heading" className="headline">
                Designed for people <span className="soft">the web often forgets.</span>
              </h2>
            </div>
            <div className="bento">
              <article className="tile">
                <h3>Voice in, voice out</h3>
                <p>Talk to CareRoute and hear its answers. Typing always works too.</p>
              </article>
              <article className="tile">
                <h3>Large text, high contrast</h3>
                <p>One tap makes everything bigger and sharper, and it remembers your choice.</p>
              </article>
              <article className="tile">
                <h3>Plain language</h3>
                <p>Short sentences, full dates, one question at a time. Works with screen readers.</p>
              </article>
            </div>
          </section>
        </div>

        <section id="privacy" className="section" aria-labelledby="privacy-heading">
          <div className="section-head">
            <p className="eyebrow">Privacy by design</p>
            <h2 id="privacy-heading" className="headline">
              Your details stay <span className="highlight">where they belong.</span>
            </h2>
            <p>
              CareRoute plans with zones, dates and times. Your name, phone and address are typed only on each service&apos;s
              own window, never passed between assistants. The assistant runs in your browser, on the AI provider you choose,
              and CareRoute keeps no account and no server-side data.
            </p>
          </div>
        </section>
      </main>
      <footer className="footer">
        <p>
          CareRoute · Built for the Cognizant Open Agentic Web Challenge. It runs its assistant in your browser, on the AI
          provider you choose. Riverbend and its services are fictional: no real appointments, rides or orders are made.
        </p>
      </footer>
    </>
  );
}
