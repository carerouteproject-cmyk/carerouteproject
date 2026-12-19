"use client";
/**
 * The navigation pieces every CareRoute site shares: the voice mode button, the display
 * switches (larger text and dark mode) and the bar a partner site puts them in.
 */
import type { ReactNode } from "react";
import { updateSettings, usePageSettings } from "./page-settings";

/**
 * First stop for the keyboard and screen readers: the accessibility layer
 * (careroute-a11y.js) turns voice mode on and off from any [data-voice-toggle].
 */
export function VoiceModeButton() {
  return (
    <button
      type="button"
      className="voice-mode-toggle"
      data-voice-toggle=""
      aria-pressed="false"
      title="The assistant reads everything aloud and listens after each answer. Shortcut: Alt+V."
    >
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z" />
      </svg>
      <span className="voice-mode-label">Voice mode</span>
    </button>
  );
}

/** The compact switches for larger text and dark mode. */
export function DisplaySettings() {
  const { text, theme } = usePageSettings();
  const large = text === "large";
  const dark = theme === "dark";
  return (
    <div className="display-settings" role="group" aria-label="Display settings">
      <button
        type="button"
        className="round-toggle"
        aria-pressed={large}
        aria-label="Larger text"
        title="Larger text"
        onClick={() => updateSettings({ text: large ? "" : "large" })}
      >
        <span aria-hidden="true">A+</span>
      </button>
      <button
        type="button"
        className="round-toggle"
        aria-pressed={dark}
        aria-label="Dark mode"
        title="Dark mode"
        onClick={() => updateSettings({ theme: dark ? "" : "dark" })}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" />
        </svg>
      </button>
    </div>
  );
}

/** Props of {@link SiteNav}. */
export interface SiteNavProps {
  /** The site's mark and name, as a link with the class "brand". */
  brand: ReactNode;
  /** The page's sections, in order. */
  sections: Array<{ href: string; label: string }>;
  /** The button that leads to the assistant. */
  ask: string;
}

/** The bar at the top of a site. It stays there while the page scrolls. */
export function SiteNav({ brand, sections, ask }: SiteNavProps) {
  return (
    <nav className="nav" aria-label="Main">
      <div className="wrap">
        <VoiceModeButton />
        {brand}
        <ul className="nav-links">
          {sections.map((section) => (
            <li key={section.href}>
              <a href={section.href}>{section.label}</a>
            </li>
          ))}
        </ul>
        <div className="nav-actions">
          <DisplaySettings />
          <a className="btn btn-dark btn-small nav-ask" href="#assistant">
            {ask}
          </a>
        </div>
      </div>
    </nav>
  );
}
