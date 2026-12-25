/**
 * "For businesses": how a clinic, ride service, pharmacy or any other business joins
 * CareRoute, and the voice kit CareRoute shares with every agentic site.
 *
 * A business never installs CareRoute. It publishes its own agent with the Open Agentic
 * Web standard, and CareRoute (or any other agentic site) can then work with it.
 */
import { RevealWords } from "@careroute/agent-kit/scroll-reveal";

/** The public code: CareRoute, the Riverbend example sites and the voice kit. */
const REPOSITORY = "https://github.com/carerouteproject-cmyk/carerouteproject";

/** A complete example of a business's agentic site (its code is in the repository). */
const EXAMPLE_SITE = "https://riverbend-clinic.vercel.app/";

/** Cognizant's guide to publishing an agent on an existing website. */
const AGENTIFY_GUIDE = "https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website";

/** The steps a business follows to join. */
const STEPS = [
  {
    title: "Publish your agent",
    text: "Add an agent to your own website with the Open Agentic Web standard: a public agent file, your agent's instructions and the actions it can take. Your systems stay as they are.",
  },
  {
    title: "Share what anyone may ask",
    text: "Open your read-only actions, such as free times, prices or stock, to every site. Keep bookings for the sites you trust, and confirm each one in your own window.",
  },
  {
    title: "Be found",
    text: "Get on Cognizant's public list: visitors search it under “Connected services”, or paste your address, and CareRoute asks them before it contacts you.",
  },
];

/** The lines a site adds to give its chat voice. */
const VOICE_SNIPPET = `<script type="module">
  import { attachVoice } from "https://careroute-tau.vercel.app/a11y/careroute-a11y.js";
  attachVoice();
</script>`;

export function ForBusinesses() {
  return (
    <section id="businesses" className="section wrap" aria-labelledby="businesses-heading">
      <p className="label" data-reveal="left">For businesses</p>
      <h2 id="businesses-heading">
        <RevealWords>Join the route. No integration deal needed.</RevealWords>
      </h2>
      <p className="biz-lead" data-reveal="up">
        You don&apos;t install CareRoute. You publish your own agent, and CareRoute, or any other agentic site, can work
        with it. Each business keeps its own rules and confirms its own bookings.
      </p>

      <ol className="biz-steps">
        {STEPS.map((step, index) => (
          <li key={step.title} className="biz-card" data-reveal="grow">
            <span className="biz-num" aria-hidden="true">
              {index + 1}
            </span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
      <div className="biz-links" data-reveal="up">
        <a className="btn btn-dark" href={AGENTIFY_GUIDE} target="_blank" rel="noreferrer">
          Cognizant&apos;s guide to publishing an agent <span className="visually-hidden">(opens in a new tab)</span>
        </a>
        <a className="btn btn-light" href={EXAMPLE_SITE} target="_blank" rel="noreferrer">
          See an example: Riverbend Clinic <span className="visually-hidden">(opens in a new tab)</span>
        </a>
        <a className="btn btn-light" href={`${REPOSITORY}/blob/main/docs/join-careroute.md`} target="_blank" rel="noreferrer">
          Signed receipts and moves: add two addresses <span className="visually-hidden">(opens in a new tab)</span>
        </a>
      </div>

      <div className="biz-kit" data-reveal="grow">
        <div data-reveal="left">
          <h3>Give any agentic site a voice</h3>
          <p>
            CareRoute&apos;s voice kit adds “Speak” and “Read aloud” to the chat of any site built on Cognizant&apos;s
            runtime. It reads replies, consent cards and confirmations aloud, and voice never confirms anything on its
            own. Free and open source.
          </p>
          <a className="btn btn-light" href={REPOSITORY} target="_blank" rel="noreferrer">
            All our code on GitHub <span className="visually-hidden">(opens in a new tab)</span>
          </a>
        </div>
        <figure data-reveal="right">
          <figcaption>Add these lines to your page:</figcaption>
          <pre>
            <code>{VOICE_SNIPPET}</code>
          </pre>
        </figure>
      </div>
    </section>
  );
}
