/**
 * / — CareRoute's single page. The headline and the animated city introduce it, and the
 * assistant follows at once, with no sign-in, so the conformance check and every visitor
 * find it at the site's main address. How it works, openness, accessibility and privacy
 * come below, then how businesses join. /app redirects here.
 */
import type { Metadata } from "next";
import { CarePanel } from "@/components/CarePanel";
import { CityHero } from "@/components/city/CityHero";
import { AccessTiles } from "@/components/DisplaySettings";
import { ForBusinesses } from "@/components/ForBusinesses";
import { HowItWorks } from "@/components/HowItWorks";
import { Icon } from "@/components/Icon";
import { Logo, SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "CareRoute — your assistant",
};

/** Kinds of sites CareRoute can work with. */
const SITE_KINDS = ["Clinics", "Hospitals", "Rides", "Pharmacies", "Groceries", "Home care", "Community centers", "Laboratories"];

/** The headline's words, which appear one by one. */
const HEADLINE: Array<Array<{ word: string; look?: string }>> = [
  [{ word: "Care" }, { word: "is" }, { word: "not" }, { word: "one" }],
  [{ word: "website.", look: "soft" }],
  [{ word: "It's" }, { word: "an" }, { word: "agentic" }, { word: "Route.", look: "highlight" }],
];

/** The animated headline. Screen readers get it as one sentence. */
function Headline() {
  let order = 0;
  return (
    <h1>
      <span className="visually-hidden">Care is not one website. It&apos;s an agentic Route.</span>
      <span aria-hidden="true">
        {HEADLINE.map((line, index) => (
          <span className="headline-line" key={index}>
            {line.map(({ word, look }) => (
              <span key={word} className={look ? `word ${look}` : "word"} style={{ animationDelay: `${order++ * 90}ms` }}>
                {word}
              </span>
            ))}
          </span>
        ))}
      </span>
    </h1>
  );
}

export default function HomePage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <header className="hero">
          <div className="wrap">
            <Headline />
            <p className="hero-text">Your doctor, your ride and your medicine, arranged in one conversation.</p>
            <div className="hero-actions">
              <a className="btn btn-dark" href="#assistant">
                Start talking <Icon name="down" />
              </a>
              <a className="btn btn-light" href="#how">
                See how it works
              </a>
            </div>
          </div>
          <CityHero />
        </header>

        <CarePanel />

        <section id="how" className="section wrap" aria-labelledby="how-heading">
          <p className="label">How it works</p>
          <h2 id="how-heading" className="reveal">
            From one request to a finished errand.
          </h2>
          <HowItWorks />
        </section>

        <section id="any-site" aria-labelledby="any-heading">
          <div className="tape">
            <div className="tape-track">
              {[false, true].map((copy) => (
                <ul key={String(copy)} aria-hidden={copy || undefined}>
                  {SITE_KINDS.map((kind) => (
                    <li key={kind}>{kind}</li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
          <div className="wrap join">
            <h2 id="any-heading">Any website with an open agent can join your route.</h2>
            <a className="btn btn-light" href="#services">
              Connect a website
            </a>
          </div>
        </section>

        <section id="access" className="section wrap" aria-labelledby="access-heading">
          <p className="label">Accessibility</p>
          <h2 id="access-heading" className="reveal">
            Easy to hear, see and use.
          </h2>
          <AccessTiles />
        </section>

        <section id="privacy" className="wrap" aria-labelledby="privacy-heading">
          <div className="privacy reveal">
            <div>
              <h2 id="privacy-heading">Your details stay yours.</h2>
              <p>
                You type your name, phone and address only in the window of the site you are booking with. CareRoute has no
                account and keeps nothing on a server.
              </p>
            </div>
            <div className="veil" aria-hidden="true">
              {["Name", "Phone", "Address"].map((field) => (
                <div key={field}>
                  <b>{field}</b>
                  <i />
                </div>
              ))}
            </div>
          </div>
        </section>

        <ForBusinesses />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Logo />
          <p>
            Built for the Cognizant Open Agentic Web Challenge. Riverbend and its services are fictional: no real
            appointments, rides or orders are made.
          </p>
        </div>
      </footer>
    </>
  );
}
