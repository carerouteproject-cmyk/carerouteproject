"use client";
/**
 * The page's visitor settings: larger text, dark mode and paused motion.
 *
 * Several components show the same switches (navigation and accessibility section), so
 * the state lives here, outside React. Text and theme are remembered in this browser
 * and applied before the first paint by DISPLAY_BOOT in layout.tsx; they set the data
 * attributes on <html> that globals.css reads.
 */
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "careroute.display.v1";

/** The settings every component sees. */
export interface PageSettings {
  text: "" | "large";
  theme: "" | "dark";
  /** True while the visitor has stopped the page's animations. */
  paused: boolean;
}

const DEFAULTS: PageSettings = { text: "", theme: "", paused: false };
const listeners = new Set<() => void>();
let settings: PageSettings | null = null;

/** Read the saved settings once, ignoring anything malformed. */
function current(): PageSettings {
  if (!settings) {
    const paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<PageSettings>;
      settings = { text: saved.text === "large" ? "large" : "", theme: saved.theme === "dark" ? "dark" : "", paused };
    } catch {
      settings = { ...DEFAULTS, paused };
    }
  }
  return settings;
}

/**
 * Change settings, apply them to the page and remember text and theme.
 *
 * @param changes - The settings to change.
 */
export function updateSettings(changes: Partial<PageSettings>): void {
  settings = { ...current(), ...changes };
  const root = document.documentElement;
  if (settings.text) root.dataset.text = settings.text;
  else delete root.dataset.text;
  if (settings.theme) root.dataset.theme = settings.theme;
  else delete root.dataset.theme;
  root.classList.toggle("still", settings.paused);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ text: settings.text, theme: settings.theme }));
  } catch {
    // The settings last for this visit.
  }
  listeners.forEach((listener) => listener());
}

/** Subscribe a component to the settings. The server renders the defaults. */
export function usePageSettings(): PageSettings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    () => DEFAULTS,
  );
}
