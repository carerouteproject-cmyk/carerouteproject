/**
 * Root layout of the clinic site.
 *
 * /kit/assistant.css (the runtime's chat layout) is served from public/ like the rest of
 * the agent files, then overridden by the clinic's palette in globals.css.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Riverbend Health Clinic",
  description: "Book medical appointments at Riverbend Health Clinic, with an AI assistant that runs in your browser.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* The runtime's chat layout; the clinic's palette in globals.css overrides it. */}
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
