"use client";
/**
 * The hero's picture of the clinic, by day or by night. The server sends a still picture;
 * once the moving parts have loaded they take its place and continue from the same
 * moment. Visitors who prefer reduced motion keep the still picture until they press Play.
 */
import { updateSettings, usePageSettings } from "@careroute/agent-kit/page-settings";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ClinicStage } from "./scene/clinic-stage";
import dayEmpty from "./scene/clinic-day-empty.webp";
import dayMoving from "./scene/clinic-day-moving.webp";
import day from "./scene/clinic-day.webp";
import glass from "./scene/clinic-glass.webp";
import nightEmpty from "./scene/clinic-night-empty.webp";
import nightMoving from "./scene/clinic-night-moving.webp";
import night from "./scene/clinic-night.webp";

/** Load an image, ready to draw. */
async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/**
 * @param props.children - What is pinned over the picture.
 */
export function ClinicScene({ children }: { children: ReactNode }) {
  const { paused, theme } = usePageSettings();
  const empty = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ClinicStage | null>(null);
  /** The theme whose moving picture is on the page. */
  const [live, setLive] = useState<string | null>(null);
  // Nothing more is downloaded until the animation first plays.
  const [wanted, setWanted] = useState(false);
  const playing = useRef(false);

  useEffect(() => {
    playing.current = !paused;
    stage.current?.setPlaying(!paused);
    if (paused) return;
    // React first renders the server's settings; the visitor's follow at once and cancel this.
    const timer = setTimeout(() => setWanted(true), 50);
    return () => clearTimeout(timer);
  }, [paused]);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    // <html> already has the right theme before React reads the saved settings.
    const dark = document.documentElement.dataset.theme === "dark";
    void Promise.all([load((dark ? nightEmpty : dayEmpty).src), load((dark ? nightMoving : dayMoving).src), load(glass.src)])
      .then(([background, moving, shape]) => {
        if (!current || !empty.current || !canvas.current) return;
        empty.current.src = background.src;
        stage.current = new ClinicStage(canvas.current, { moving, glass: shape });
        stage.current.setPlaying(playing.current);
        setLive(theme);
      })
      // Without the moving parts, the still picture stays.
      .catch(() => {});
    return () => {
      current = false;
      stage.current?.dispose();
      stage.current = null;
    };
  }, [wanted, theme]);

  return (
    <div className="scene" data-live={live === theme ? "" : undefined}>
      <div className="scene-picture">
        {/* globals.css shows the picture for the theme; a hidden lazy image is not loaded. */}
        <img
          className="scene-day"
          src={day.src}
          width={day.width}
          height={day.height}
          alt="The clinic: a white building with a glass elevator, a level path to the door and an accessible van in the drop-off bay."
        />
        <img
          className="scene-night"
          src={night.src}
          width={night.width}
          height={night.height}
          loading="lazy"
          alt="The clinic at night, with its windows lit and an accessible van in the drop-off bay."
        />
        <div className="scene-live" aria-hidden="true">
          <img ref={empty} alt="" />
          <canvas ref={canvas} />
        </div>
      </div>
      {children}
      <button type="button" className="btn btn-light btn-small scene-pause" onClick={() => updateSettings({ paused: !paused })}>
        {paused ? "Play" : "Pause"}
        <span className="visually-hidden"> animations</span>
      </button>
    </div>
  );
}
