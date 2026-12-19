"use client";
/**
 * A site's picture, by day or by night. The server sends a still picture; once the moving
 * parts have loaded they take its place and continue from the same moment. Visitors who
 * prefer reduced motion keep the still picture until they press Play.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { updateSettings, usePageSettings } from "../page-settings";
import type { PhotoStage } from "./photo-stage";

/** An imported image file. */
export interface Picture {
  src: string;
  width: number;
  height: number;
}

/** One theme's images: the still picture, the same without what moves, and the sheet of what moves. */
export interface SceneImages {
  still: Picture;
  empty: Picture;
  moving: Picture;
  /** What the still picture shows, for people who do not see it. */
  alt: string;
}

/** Load an image, ready to draw. */
export async function loadPicture(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Props of {@link LiveScene}. */
export interface LiveSceneProps {
  day: SceneImages;
  night: SceneImages;
  /** Opens the site's stage on the canvas, once the sheet of photographs has loaded. */
  open: (canvas: HTMLCanvasElement, moving: HTMLImageElement) => PhotoStage | Promise<PhotoStage>;
  /** What is pinned over the picture. */
  children: ReactNode;
}

/** The picture with its Pause button. styles/partner-page.css dresses it. */
export function LiveScene({ day, night, open, children }: LiveSceneProps) {
  const { paused, theme } = usePageSettings();
  const empty = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<PhotoStage | null>(null);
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
    const images = document.documentElement.dataset.theme === "dark" ? night : day;
    void Promise.all([loadPicture(images.empty.src), loadPicture(images.moving.src)])
      .then(async ([background, moving]) => {
        if (!current || !empty.current || !canvas.current) return;
        const opened = await open(canvas.current, moving);
        if (!current) {
          opened.dispose();
          return;
        }
        empty.current.src = background.src;
        stage.current = opened;
        opened.setPlaying(playing.current);
        setLive(theme);
      })
      // Without the moving parts, the still picture stays.
      .catch(() => {});
    return () => {
      current = false;
      stage.current?.dispose();
      stage.current = null;
    };
    // The images and `open` never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, theme]);

  return (
    <div className="scene" data-live={live === theme ? "" : undefined}>
      <div className="scene-picture">
        {/* The stylesheet shows the picture for the theme; a hidden lazy image is not loaded. */}
        <img className="scene-day" src={day.still.src} width={day.still.width} height={day.still.height} alt={day.alt} />
        <img className="scene-night" src={night.still.src} width={night.still.width} height={night.still.height} loading="lazy" alt={night.alt} />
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
