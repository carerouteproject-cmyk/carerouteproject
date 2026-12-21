/**
 * The family page: a read-only copy of a visitor's errand, opened from a link they sent.
 * The plan is in the link's fragment (see src/lib/family-share.ts), so the server never
 * sees it and the page reads it in the browser.
 */
import type { Metadata } from "next";
import { Logo } from "@/components/SiteNav";
import { FamilyPlan } from "@/components/FamilyPlan";

export const metadata: Metadata = {
  title: "A shared errand — CareRoute",
  description: "Times and codes someone shared with you from CareRoute.",
  // A shared plan is private to whoever has the link: never index it.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function FamilyPage() {
  return (
    <div className="family-page">
      <header className="family-head">
        <Logo />
      </header>
      <main id="main">
        <FamilyPlan />
      </main>
    </div>
  );
}
