"use client";
/**
 * The animated city under the headline: an accessible van drives from a home to a clinic
 * and a pharmacy, and a label appears at each stop. Decorative, with a Pause button.
 */
import { useEffect, useRef } from "react";
import { updateSettings, usePageSettings } from "@careroute/agent-kit/page-settings";
import { Icon, type IconName } from "../Icon";
import { CityStage } from "./city-stage";

/** The label of each stop, in the order of STOPS in city-map.ts. */
const LABELS: Array<{ icon: IconName; title: string; detail: string }> = [
  { icon: "home", title: "Your home", detail: "Van at 9:16 AM" },
  { icon: "clinic", title: "Dr. Hana Sato", detail: "10:00 AM, confirmed" },
  { icon: "pill", title: "Your medicine", detail: "3:00 PM, delivery set" },
];

/** The theme on <html>, which is already right before React reads the saved settings. */
const isDark = () => document.documentElement.dataset.theme === "dark";

export function CityHero() {
  const { paused, theme } = usePageSettings();
  const frame = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const route = useRef<HTMLCanvasElement>(null);
  const solid = useRef<HTMLCanvasElement>(null);
  const labels = useRef<Array<HTMLDivElement | null>>([]);
  const stage = useRef<CityStage | null>(null);

  useEffect(() => {
    if (!frame.current || !ground.current || !route.current || !solid.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const created = new CityStage(
      {
        frame: frame.current,
        ground: ground.current,
        route: route.current,
        solid: solid.current,
        labels: labels.current.filter((label) => label !== null),
      },
      still,
      isDark(),
    );
    stage.current = created;
    return () => {
      created.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => stage.current?.setPaused(paused), [paused]);

  useEffect(() => stage.current?.setNight(isDark()), [theme]);

  return (
    <div className="city" ref={frame}>
      <div
        className="city-scene"
        role="img"
        aria-label="Illustration: an accessible van drives through a small city, from a home to a clinic and a pharmacy."
      >
        <canvas ref={ground} />
        <canvas ref={route} />
        <canvas ref={solid} />
        {LABELS.map((label, index) => (
          <div
            key={label.icon}
            className="pin"
            ref={(element) => {
              labels.current[index] = element;
            }}
          >
            <Icon name={label.icon} boxed />
            <div>
              <b>{label.title}</b>
              <small>{label.detail}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="city-controls">
        <span>Illustrative simulation</span>
        <button type="button" className="btn btn-light btn-small" onClick={() => updateSettings({ paused: !paused })}>
          {paused ? "Play" : "Pause"}
          <span className="visually-hidden"> animations</span>
        </button>
      </div>
    </div>
  );
}
