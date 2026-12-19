/**
 * Root layout of CareRoute's single page.
 *
 * The visitor's display settings (larger text, dark mode) are applied before the
 * first paint by a tiny inline script, so the page never flashes at the wrong size.
 */
import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import type { ReactNode } from "react";
import { DISPLAY_BOOT } from "@careroute/agent-kit/display-boot";
import "./globals.css";

export const metadata: Metadata = {
  title: "CareRoute — one assistant for every errand",
  description:
    "CareRoute books the doctor, arranges an accessible ride and orders the medicine across independent websites, by voice or chat. Built on the Open Agentic Web.",
};

/** CareRoute's typeface, served from this site. */
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DISPLAY_BOOT }} />
        {/* The runtime's chat layout; globals.css restyles it. */}
        <link rel="stylesheet" href="/kit/assistant.css" />
        {/* Voice controls, loaded early so the navigation's Voice mode button is styled at once. */}
        <link rel="stylesheet" href="/a11y/careroute-a11y.css" data-careroute-a11y="" />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
