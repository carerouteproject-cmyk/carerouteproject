/**
 * / — the CareRoute landing page: what it does, how it works, that it works with any
 * agentic website, accessibility and privacy. The assistant itself lives at /app.
 */
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";

/** The preview card's errand, as CareRoute's panel would show it. */
const PREVIEW_STEPS = [
  { icon: "🩺", title: "Cardiology with Dr. Sato", meta: "Tue, Dec 22 · 10:00 AM · Step-free room", status: "Booked" },
  { icon: "🚐", title: "Wheelchair van to the clinic", meta: "Pickup 9:20 AM · Arrives 9:45 AM · $27.00", status: "Booked" },
  { icon: "💊", title: "Blood pressure monitor", meta: "Delivery Tue, 3–6 PM · Free", status: "Ordered" },
];

/** Kinds of sites CareRoute can work with. */
const SITE_KINDS = ["Clinics", "Hospitals", "Ride services", "Pharmacies", "Groceries", "Home care", "Community centers", "Any agentic website"];

export default function LandingPage() {
  return (
    <>
      <SiteNav variant="landing" />
      <main id="main">
        <section className="hero" aria-labelledby="hero-heading">
          <div className="hero-inner">
            <div>
              <p className="eyebrow">Built on the Open Agentic Web</p>
              <h1 id="hero-heading" className="display">
                One errand. <span className="soft">Many websites.</span> <span className="highlight">Just ask.</span>
              </h1>
              <p className="lead">
                CareRoute books the doctor, arranges an accessible ride that gets you there on time and orders your medicine,
                across independent websites, by voice or by typing. Made for older people and anyone with low vision or
                reduced mobility.
              </p>
              <div className="hero-actions">
                <Link className="btn btn-accent" href="/app">
                  Open CareRoute <span aria-hidden="true">→</span>
                </Link>
                <a className="btn btn-light" href="#how">
                  See how it works
                </a>
              </div>
              <ul className="checks">
                <li>No sign-up</li>
                <li>Voice or text</li>
                <li>You approve every step</li>
              </ul>
            </div>

            <figure className="mock" aria-label="Example: CareRoute planning an errand">
              <div className="mock-bar">
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <strong>My errand · this week</strong>
              </div>
              <div className="mock-body">
                <p className="bubble bubble-user">
                  I need a heart doctor next week, a wheelchair van to get there, and my blood pressure monitor delivered.
                </p>
                <p className="bubble bubble-bot">Done. Here is your plan. Each site asked you before it booked.</p>
                {PREVIEW_STEPS.map((step) => (
                  <div key={step.title} className="step-row">
                    <span className="step-icon" aria-hidden="true">
                      {step.icon}
                    </span>
                    <div>
                      <p>
                        <strong>{step.title}</strong>
                      </p>
                      <p>
                        <small>{step.meta}</small>
                      </p>
                    </div>
                    <span className="status">{step.status}</span>
                  </div>
                ))}
              </div>
            </figure>
          </div>
        </section>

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

        <section className="cta" aria-labelledby="cta-heading">
          <h2 id="cta-heading" className="headline">
            Try the demo city of Riverbend.
          </h2>
          <p className="lead">A clinic, a ride service and a pharmacy are already connected. Ask for anything.</p>
          <div className="hero-actions" style={{ justifyContent: "center" }}>
            <Link className="btn btn-accent" href="/app">
              Open CareRoute <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      </main>
      <footer className="footer">
        <p>
          CareRoute · Built for the Cognizant Open Agentic Web Challenge. Riverbend and its services are fictional; no real
          appointments, rides or orders are made.
        </p>
      </footer>
    </>
  );
}
