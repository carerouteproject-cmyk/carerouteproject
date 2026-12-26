"use client";
/**
 * The pharmacy page: the beginning with the search and the capsule, the products with
 * the basket, the assistant and what to know. Every operation goes through the
 * shared page object, so the visitor's own clicks and the assistant's actions fill the
 * same basket.
 */
import { AssistantSection, importPublicModule, usePageObject, usePageSnapshot } from "@careroute/agent-kit/react";
import { ScrollReveal } from "@careroute/agent-kit/scroll-reveal";
import { SiteNav } from "@careroute/agent-kit/site-nav";
import type { PharmacyPage, PharmacyPageModule } from "@/lib/pharmacy-page-types";
import type { PharmacyInfo, PublicProduct } from "@/server/pharmacy-types";
import { GoodToKnow } from "./GoodToKnow";
import { Store } from "./Store";

/** The page module's URL: the same one site.js and site-actions.js import. */
const PAGE_MODULE_URL = "/js/pharmacy-page.js";

/** The page's sections, in order. The assistant has its own button beside them. */
const SECTIONS = [
  { href: "#shop", label: "Products" },
  { href: "#good-to-know", label: "Good to know" },
];

/** What the page shows while its page object loads. */
const LOADING = { results: { criteria: null, products: [] }, basket: [], lastOrder: null };

interface Props {
  info: PharmacyInfo;
  /** The catalog the server rendered, shown until the visitor searches. */
  catalog: PublicProduct[];
}

/** The pharmacy's mark, a capsule, and its name. */
function Brand() {
  return (
    <a className="brand" href="#main">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#4d5a27" />
        <g transform="rotate(40 16 16)">
          <path d="M11 14.500V11a5 5 0 0 1 10 0v3.500z" fill="#ffffff" />
          <path d="M11 17.500V21a5 5 0 0 0 10 0v-3.500z" fill="#cbd79d" />
        </g>
      </svg>
      <span>
        <span className="brand-city">Riverbend </span>Pharmacy
      </span>
    </a>
  );
}

function LiveStore({ page, catalog }: { page: PharmacyPage; catalog: PublicProduct[] }) {
  return <Store page={page} catalog={catalog} {...usePageSnapshot(page)} />;
}

export function PharmacyApp({ info, catalog }: Props) {
  const { page, error } = usePageObject(async () => {
    const module = await importPublicModule<PharmacyPageModule>(PAGE_MODULE_URL);
    return module.App.ready(info);
  });

  return (
    <>
      <SiteNav brand={<Brand />} sections={SECTIONS} ask="Ask the pharmacy" />
      <ScrollReveal />
      <main id="main">
        {error ? (
          <p role="alert" className="wrap form-error">
            The ordering tools could not load. Please call {info.facts.phone}.
          </p>
        ) : null}
        {page ? <LiveStore page={page} catalog={catalog} /> : <Store page={null} info={info} catalog={catalog} {...LOADING} />}

        <section className="wrap board board-small" aria-label="Pharmacy assistant">
          <AssistantSection
            heading="Ask the pharmacy"
            intro="Find a product or fill your basket by asking. Type or speak."
            note="Nothing is ordered without your yes. It gives no medical advice: for that, call the pharmacist. With the free AI, your messages pass through our server to an AI provider; we do not store them, and the chat goes when you close this tab. With your own key they go straight to your provider, and the chat stays in this browser."
            ready={page !== null}
          />
        </section>

        <GoodToKnow info={info} />
      </main>
      <footer className="footer">
        <div className="wrap">
          <Brand />
          <p>Riverbend is a fictional city. This is a demo for the Open Agentic Web Challenge; no real orders are placed.</p>
        </div>
      </footer>
    </>
  );
}
