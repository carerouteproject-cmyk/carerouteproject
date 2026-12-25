/**
 * /spec — CareRoute checks itself against §6 of the Open Agentic Web spec, live, in the
 * visitor's browser (public/js/spec-check.js).
 */
import type { Metadata } from "next";
import { Logo } from "@/components/SiteNav";
import { SpecCheck } from "@/components/SpecCheck";

export const metadata: Metadata = {
  title: "Spec self-check — CareRoute",
  description: "CareRoute runs the Open Agentic Web's interoperability checks on itself, in your browser.",
};

export default function SpecPage() {
  return (
    <div className="family-page">
      <header className="family-head">
        <Logo />
      </header>
      <main id="main" className="spec-check">
        <h1>Does CareRoute follow the spec?</h1>
        <p>
          These are the seven points of{" "}
          <a href="https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md#6-mvp-interoperability-checks">
            §6, MVP Interoperability Checks
          </a>
          . Your browser runs them now, with the runtime the assistant uses, on CareRoute&apos;s published files.
        </p>
        <SpecCheck />
        <p>
          <a href="/">Back to the assistant</a>
        </p>
      </main>
    </div>
  );
}
