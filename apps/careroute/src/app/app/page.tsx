/**
 * /app — the CareRoute panel. This is the URL submitted to the conformance check: it
 * holds the assistant, with no sign-in, as the check requires.
 */
import type { Metadata } from "next";
import { CarePanel } from "@/components/CarePanel";
import { SiteNav } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "CareRoute — your assistant",
};

export default function PanelPage() {
  return (
    <>
      <SiteNav variant="panel" />
      <CarePanel />
      <footer className="footer">
        <p>
          CareRoute runs its assistant in your browser, on the AI provider you choose. The Riverbend demo services are
          fictional: no real appointments, rides or orders are made.
        </p>
      </footer>
    </>
  );
}
