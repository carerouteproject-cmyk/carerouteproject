/**
 * Root layout of CareRoute: the landing page (/) and the panel (/app).
 *
 * The visitor's display settings (larger text, high contrast) are applied before the
 * first paint by a tiny inline script, so the page never flashes at the wrong size.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "CareRoute — one assistant for every errand",
  description:
    "CareRoute books the doctor, arranges an accessible ride and orders the medicine across independent websites, by voice or chat. Built on the Open Agentic Web.",
};

/** Applies saved display settings before paint. Keep in sync with DisplaySettings.tsx. */
const DISPLAY_BOOT = `try{var s=JSON.parse(localStorage.getItem("careroute.display.v1")||"{}");if(s.text)document.documentElement.dataset.text=s.text;if(s.contrast)document.documentElement.dataset.contrast=s.contrast}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DISPLAY_BOOT }} />
        {/* The runtime's chat layout; globals.css restyles it. */}
        <link rel="stylesheet" href="/kit/assistant.css" />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
