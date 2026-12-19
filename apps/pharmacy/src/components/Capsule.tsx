"use client";
/**
 * The capsule of the page's beginning. It arrives closed, opens, lets its grains out and
 * keeps floating; scrolling down pulls it farther apart. globals.css moves the pieces,
 * which scripts/cut-capsule.mjs cut from one photo, and they share one frame. Without
 * animations it is simply open.
 */
import { updateSettings, usePageSettings } from "@careroute/agent-kit/page-settings";
import { useEffect, useRef } from "react";
import body from "./photos/capsule-body.webp";
import cap from "./photos/capsule-cap.webp";
import far from "./photos/capsule-far.webp";
import front from "./photos/capsule-front.webp";
import heart from "./photos/capsule-heart.webp";
import near from "./photos/capsule-near.webp";

/** The pieces, from the back to the front. */
const PIECES = { body, far, heart, near, cap, front };

export function Capsule() {
  const { paused } = usePageSettings();
  const capsule = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = capsule.current;
    if (paused || !element) return;
    let waiting = 0;
    const follow = () => {
      waiting ||= requestAnimationFrame(() => {
        waiting = 0;
        element.style.setProperty("--scroll", Math.min(1, window.scrollY / 700).toFixed(3));
      });
    };
    follow();
    window.addEventListener("scroll", follow, { passive: true });
    return () => {
      window.removeEventListener("scroll", follow);
      cancelAnimationFrame(waiting);
    };
  }, [paused]);

  return (
    <>
      <div className="capsule" ref={capsule} role="img" aria-label="An open capsule with green and cream grains floating between its halves">
        {Object.entries(PIECES).map(([name, image]) => (
          <span key={name} className={`capsule-${name}`}>
            <img src={image.src} width={image.width} height={image.height} alt="" />
          </span>
        ))}
      </div>
      <button type="button" className="btn btn-light btn-small capsule-pause" onClick={() => updateSettings({ paused: !paused })}>
        {paused ? "Play" : "Pause"}
        <span className="visually-hidden"> animations</span>
      </button>
    </>
  );
}
