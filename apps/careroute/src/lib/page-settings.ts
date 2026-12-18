"use client";
/**
 * The page's visitor settings: larger text, high contrast and paused motion.
 *
 * Several components show the same switches (navigation and accessibility section), so
 * the state lives here, outside React. Text and contrast are remembered in this browser
 * and applied before the first paint by DISPLAY_BOOT in layout.tsx; they set the data
 * attributes on <html> that globals.css reads.
 */
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "careroute.display.v1";

/** The settings every component sees. */
export interface PageSettings {
  text: "" | "large";
  contrast: "" | "high";
  /** True while the visitor has stopped the page's animations. */
  paused: boolean;
}

const DEFAULTS: PageSettings = { text: "", contrast: "", paused: false };
const listeners = new Set<() => void>();
let settings: PageSettings | null = null;

/** Read the saved settings once, ignoring anything malformed. */
function current(): PageSettings {
  if (!settings) {
    const paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<PageSettings>;
      settings = { text: saved.text === "large" ? "large" : "", contrast: saved.contrast === "high" ? "high" : "", paused };
    } catch {
      settings = { ...DEFAULTS, paused };
    }
  }
  return settings;
}

/**
 * Change settings, apply them to the page and remember text and contrast.
 *
 * @param changes - The settings to change.
 */
export function updateSettings(changes: Partial<PageSettings>): void {
  settings = { ...current(), ...changes };
  const root = document.documentElement;
  if (settings.text) root.dataset.text = settings.text;
  else delete root.dataset.text;
  if (settings.contrast) root.dataset.contrast = settings.contrast;
  else delete root.dataset.contrast;
  root.classList.toggle("still", settings.paused);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ text: settings.text, contrast: settings.contrast }));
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
