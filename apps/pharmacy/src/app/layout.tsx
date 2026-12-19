/**
 * Root layout of the pharmacy site.
 *
 * The visitor's display settings (larger text, dark mode) are applied before the first
 * paint by a tiny inline script. The design system comes from packages/agent-kit/src/styles,
 * shared with CareRoute; globals.css gives it the pharmacy's olive green.
 */
import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import type { ReactNode } from "react";
import { DISPLAY_BOOT } from "@careroute/agent-kit/display-boot";
import "./globals.css";

export const metadata: Metadata = {
  title: "Riverbend Pharmacy",
  description: "Order medicines and health products for pickup or delivery, with an AI assistant that runs in your browser.",
};

/** The typeface every CareRoute site shares, served from this site. */
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DISPLAY_BOOT }} />
        {/* The runtime's chat layout; the shared assistant panel restyles it. */}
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
