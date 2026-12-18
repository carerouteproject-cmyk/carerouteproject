"use client";
/**
 * Larger text and high contrast toggles. They set data attributes on <html> that the
 * design system reads, and remember the choice in this browser (see DISPLAY_BOOT in
 * layout.tsx, which applies it before the first paint).
 */
import { useEffect, useState } from "react";

const STORAGE_KEY = "careroute.display.v1";

/** The two display settings. */
interface Display {
  text: "" | "large";
  contrast: "" | "high";
}

/** Read the saved settings, ignoring anything malformed. */
function readDisplay(): Display {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<Display>;
    return { text: saved.text === "large" ? "large" : "", contrast: saved.contrast === "high" ? "high" : "" };
  } catch {
    return { text: "", contrast: "" };
  }
}

export function DisplaySettings() {
  const [display, setDisplay] = useState<Display>({ text: "", contrast: "" });

  // Read after mount: the server cannot know the visitor's choice.
  useEffect(() => setDisplay(readDisplay()), []);

  /** Apply and remember a change. */
  function update(next: Display) {
    setDisplay(next);
    const root = document.documentElement;
    if (next.text) root.dataset.text = next.text;
    else delete root.dataset.text;
    if (next.contrast) root.dataset.contrast = next.contrast;
    else delete root.dataset.contrast;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The setting lasts for this visit.
    }
  }

  return (
    <div className="display-settings" role="group" aria-label="Display settings">
      <button
        type="button"
        className="btn btn-light btn-small toggle"
        aria-pressed={display.text === "large"}
        onClick={() => update({ ...display, text: display.text ? "" : "large" })}
      >
        <span aria-hidden="true">A+</span> Larger text
      </button>
      <button
        type="button"
        className="btn btn-light btn-small toggle"
        aria-pressed={display.contrast === "high"}
        onClick={() => update({ ...display, contrast: display.contrast ? "" : "high" })}
      >
        <span aria-hidden="true">◐</span> High contrast
      </button>
    </div>
  );
}
