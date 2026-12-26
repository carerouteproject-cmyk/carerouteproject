"use client";
/**
 * The animated city under the headline tells what CareRoute does, with no AI and no click:
 * one request books the doctor, the van and the medicine; when the clinic moves the visit,
 * the rest moves too; and the van leaves. The errand is made up; its new times come from the rules real ones
 * use (lib/sample-errand.ts). It has a Pause button.
 */
import { useEffect, useRef, useState } from "react";
import { updateSettings, usePageSettings } from "@careroute/agent-kit/page-settings";
import { Icon, type IconName } from "../Icon";
import { sampleRepairs } from "@/lib/sample-errand";
import { CityStage } from "./city-stage";

/**
 * The label of each stop, in the order of STOPS in city-map.ts: its first time, why that
 * stops fitting, and the parts of the story (city-stage.ts) in which it clashes and moves.
 */
const LABELS: Array<{ icon: IconName; title: string; time: string; problem: string; movesIn: number }> = [
  { icon: "van", title: "Your van", time: "8:45 AM", problem: "much too early", movesIn: 5 },
  { icon: "clinic", title: "Your doctor", time: "9:00 AM", problem: "", movesIn: 4 },
  { icon: "pill", title: "Your medicine", time: "3 PM to 6 PM", problem: "you will be out", movesIn: 5 },
];

/** What each part of the story says above the city, short enough for one line on a phone. */
const CAPTIONS = [
  "You ask once, by voice or in writing.",
  "CareRoute books your doctor.",
  "It books a van that gets you there.",
  "It has your medicine delivered.",
  "What if the clinic moves your visit?",
  "It finds new times. You confirm them.",
  "Your whole day, in one conversation.",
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
  const [scene, setScene] = useState(0);
  /** The new time of each stop. */
  const [moved, setMoved] = useState(["", "2:30 PM", ""]);

  useEffect(() => {
    sampleRepairs().then(
      ({ repairs }) => {
        const time = (name: string) => repairs.find((repair) => repair.name === name)?.after.replace("arrives ", "") ?? "";
        setMoved([time("Ride"), "2:30 PM", time("Delivery")]);
      },
      () => {}, // Without the rules the labels keep their first times.
    );
  }, []);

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
        onScene: setScene,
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
    <>
      <p className="city-caption" aria-hidden="true" data-scene={scene}>
        <span key={scene}>{CAPTIONS[scene]}</span>
      </p>
      <div className="city" ref={frame}>
        <div
          className="city-scene"
          role="img"
          aria-label="Illustration of a sample errand. The visitor asks once, and CareRoute books a doctor's visit, a van and a delivery, each on its own website. Then the clinic moves the visit from 9:00 AM to 2:30 PM. CareRoute finds new times for the van and the delivery, the visitor confirms them, and everything fits again."
        >
          <canvas ref={ground} />
          <canvas ref={route} />
          <canvas ref={solid} />
          {LABELS.map((label, index) => {
            const done = scene >= label.movesIn && Boolean(moved[index]);
            return (
              <div
                key={label.icon}
                className="pin"
                data-state={scene < 4 ? undefined : done && !(index === 1 && scene === 4) ? "fits" : "clash"}
                ref={(element) => {
                  labels.current[index] = element;
                }}
              >
                <Icon name={label.icon} boxed />
                <div>
                  <b>{label.title}</b>
                  <small>
                    {done ? (
                      <>
                        <s>{label.time}</s> <strong>{moved[index]}</strong>
                      </>
                    ) : (
                      `${label.time}${scene > 3 && label.problem ? `, ${label.problem}` : ""}`
                    )}
                  </small>
                </div>
              </div>
            );
          })}
        </div>
        <div className="city-controls">
          <span>Sample errand</span>
          <button type="button" className="btn btn-light btn-small" onClick={() => updateSettings({ paused: !paused })}>
            {paused ? "Play" : "Pause"}
            <span className="visually-hidden"> animations</span>
          </button>
        </div>
      </div>
    </>
  );
}
