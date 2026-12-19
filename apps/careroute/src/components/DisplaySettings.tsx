"use client";
/**
 * The switches for larger text and dark mode: small ones in the navigation, and the
 * large tiles of the accessibility section, which also read a sample aloud. All of them
 * share the settings in lib/page-settings.ts.
 */
import { useState } from "react";
import { updateSettings, usePageSettings } from "@/lib/page-settings";
import { Icon } from "./Icon";
import { Wave } from "./Wave";

/** What "Listen" reads. */
const SAMPLE = "CareRoute. Your doctor, your ride and your medicine, arranged in one conversation.";

/** Change one setting to its other value. */
const toggleText = (on: boolean) => updateSettings({ text: on ? "" : "large" });
const toggleTheme = (on: boolean) => updateSettings({ theme: on ? "" : "dark" });

/** The compact switches for the navigation. */
export function DisplaySettings() {
  const { text, theme } = usePageSettings();
  const large = text === "large";
  const dark = theme === "dark";
  return (
    <div className="display-settings" role="group" aria-label="Display settings">
      <button type="button" className="round-toggle" aria-pressed={large} aria-label="Larger text" title="Larger text" onClick={() => toggleText(large)}>
        <span aria-hidden="true">A+</span>
      </button>
      <button type="button" className="round-toggle" aria-pressed={dark} aria-label="Dark mode" title="Dark mode" onClick={() => toggleTheme(dark)}>
        <Icon name="moon" />
      </button>
    </div>
  );
}

/** The accessibility section's tiles: listen, larger text and dark mode. */
export function AccessTiles() {
  const { text, theme } = usePageSettings();
  const [listen, setListen] = useState("Listen to CareRoute");
  const large = text === "large";
  const dark = theme === "dark";

  /** Read the sample aloud with the browser's own voice. */
  function readSample() {
    const speech = window.speechSynthesis;
    if (!speech) {
      setListen("Your browser cannot read aloud");
      return;
    }
    speech.cancel();
    const words = new SpeechSynthesisUtterance(SAMPLE);
    words.lang = "en-US";
    words.onstart = () => setListen("Playing…");
    words.onend = () => setListen("Listen to CareRoute");
    words.onerror = () => setListen("Listen to CareRoute");
    speech.speak(words);
  }

  return (
    <div className="tiles">
      <button type="button" className="tile" data-reveal="grow" onClick={readSample}>
        <span className="tile-art">
          <Wave bars={22} />
        </span>
        <span className="tile-name">{listen}</span>
      </button>
      <button type="button" className="tile" data-reveal="grow" aria-pressed={large} onClick={() => toggleText(large)}>
        <span className="tile-art" aria-hidden="true">
          Aa
        </span>
        <span className="tile-name">
          Larger text <span className="switch" aria-hidden="true" />
        </span>
      </button>
      <button type="button" className="tile" data-reveal="grow" aria-pressed={dark} onClick={() => toggleTheme(dark)}>
        <span className="tile-art">
          <span className="half-circle" aria-hidden="true" />
        </span>
        <span className="tile-name">
          Dark mode <span className="switch" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
