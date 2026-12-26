/**
 * / — CareRoute's single page. The headline and the animated city introduce it, and the
 * assistant follows at once, with no sign-in, so the conformance check and every visitor
 * find it at the site's main address. How it works, openness, accessibility and privacy
 * come below, then how businesses join. /app redirects here.
 */
import type { Metadata } from "next";
import { CarePanel } from "@/components/CarePanel";
import { CityHero } from "@/components/city/CityHero";
import { AccessTiles } from "@/components/AccessTiles";
import { DataPaths } from "@/components/DataPaths";
import { FindSites } from "@/components/FindSites";
import { ForBusinesses } from "@/components/ForBusinesses";
import { HowItWorks } from "@/components/HowItWorks";
import { Icon } from "@/components/Icon";
import { RepairDemo } from "@/components/RepairDemo";
import { CountUp } from "@careroute/agent-kit/count-up";
import { RevealWords, ScrollReveal } from "@careroute/agent-kit/scroll-reveal";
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
  [{ word: "It's" }, { word: "an" }, { word: "agentic Route.", look: "highlight" }],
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
      <ScrollReveal />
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

        <section id="why" className="section wrap why" aria-labelledby="why-heading">
          <h2 id="why-heading">
            <RevealWords>One doctor visit takes several websites. Most are hard to use.</RevealWords>
          </h2>
          <dl>
            <div data-reveal="up">
              <dt>
                <CountUp value="3.6" /> million
              </dt>
              <dd>
                people in the U.S. go without medical care in a year because of transportation. They are more often older and
                poorer. <a href="https://doi.org/10.3141/1924-10">Wallace et al., 2005</a>
              </dd>
            </div>
            <div data-reveal="up">
              <dt>
                <CountUp value="95.9" />%
                <span className="share" aria-hidden="true">
                  <i />
                </span>
              </dt>
              <dd>
                of the million most visited home pages have accessibility errors a machine can find.{" "}
                <a href="https://webaim.org/projects/million/">WebAIM Million, 2026</a>
              </dd>
            </div>
          </dl>
        </section>

        <section id="how" className="section wrap" aria-labelledby="how-heading">
          <p className="label" data-reveal="left">How it works</p>
          <h2 id="how-heading">
            <RevealWords>From one request to a finished errand.</RevealWords>
          </h2>
          <HowItWorks />
          <div className="what-if" data-reveal="up">
            <div>
              <h3>What if the clinic changes your appointment?</h3>
              <p>CareRoute notices, and finds new times for your ride and your delivery.</p>
            </div>
            <RepairDemo />
          </div>
        </section>

        <section id="access" className="section wrap" aria-labelledby="access-heading">
          <p className="label" data-reveal="left">Accessibility</p>
          <h2 id="access-heading">
            <RevealWords>Easy to hear, see and use.</RevealWords>
          </h2>
          <AccessTiles />
        </section>

        <section id="find-sites" aria-labelledby="any-heading">
          <div className="tape" data-reveal="up">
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
          <div className="wrap finder-section">
            <p className="label" data-reveal="left">Find care sites</p>
            <h2 id="any-heading">
              <RevealWords>Any website with an open agent can join your route.</RevealWords>
            </h2>
            <FindSites />
          </div>
        </section>

        <section id="privacy" className="wrap" aria-labelledby="privacy-heading">
          <div className="privacy" data-reveal="grow">
            <h2 id="privacy-heading">
              <RevealWords>Your details stay yours.</RevealWords>
            </h2>
            <DataPaths />
          </div>
        </section>

        <ForBusinesses />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Logo />
          <p>
            Built for the Cognizant Open Agentic Web Challenge. Riverbend and its services are fictional: no real
            appointments, rides or orders are made. <a href="/spec">Check CareRoute against the spec</a>.
          </p>
        </div>
      </footer>
    </>
  );
}
