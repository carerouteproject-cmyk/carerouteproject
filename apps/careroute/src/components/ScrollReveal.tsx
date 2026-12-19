"use client";
/**
 * Brings the page in little by little: anything marked `data-reveal` appears as scrolling
 * reaches it, and things that arrive together follow one another.
 *
 * The server sends everything visible. Only this script hides what is still below the
 * screen, so the page stays complete without it, with reduced motion and while the
 * visitor has animations paused. The assistant is never marked: it must always show.
 */
import { useEffect } from "react";
import { usePageSettings } from "@/lib/page-settings";

/** Where each kind of element comes from. The value of `data-reveal` names the kind. */
const KINDS: Record<string, { from: Keyframe; duration: number; gap: number }> = {
  up: { from: { opacity: 0, transform: "translateY(44px)" }, duration: 800, gap: 110 },
  word: { from: { opacity: 0, transform: "translateY(0.5em)", filter: "blur(8px)" }, duration: 700, gap: 60 },
  left: { from: { opacity: 0, transform: "translateX(-56px)" }, duration: 800, gap: 110 },
  right: { from: { opacity: 0, transform: "translateX(56px)" }, duration: 800, gap: 110 },
  grow: { from: { opacity: 0, transform: "translateY(50px) scale(0.94)" }, duration: 950, gap: 110 },
};

/** On narrow screens everything is stacked, so nothing comes from the sides. */
const STACKED = "(max-width: 900px)";

/** Play an element's entrance after `delay` milliseconds. Returns the wait for the next one. */
function enter(element: HTMLElement, delay: number): number {
  const name = element.dataset.reveal ?? "";
  const sideways = name === "left" || name === "right";
  const kind = KINDS[sideways && window.matchMedia(STACKED).matches ? "up" : name] ?? KINDS.up!;
  delete element.dataset.waiting;
  element.animate([kind.from, {}], {
    duration: kind.duration,
    delay,
    easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    fill: "backwards",
  });
  return delay + kind.gap;
}

export function ScrollReveal() {
  const { paused } = usePageSettings();

  useEffect(() => {
    if (paused) return;
    const waiting = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
      (element) => element.getBoundingClientRect().top > window.innerHeight,
    );
    const watching = new IntersectionObserver(
      (entries) => {
        let delay = 0;
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          watching.unobserve(target);
          delay = enter(target as HTMLElement, delay);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const element of waiting) {
      element.dataset.waiting = "";
      watching.observe(element);
    }
    return () => {
      watching.disconnect();
      for (const element of waiting) delete element.dataset.waiting;
    };
  }, [paused]);

  return null;
}

/** A heading's text, whose words appear one after another like the page's headline. */
export function RevealWords({ children }: { children: string }) {
  return children.split(" ").map((word, index) => (
    <span key={index}>
      {index ? " " : null}
      <span className="reveal-word" data-reveal="word">
        {word}
      </span>
    </span>
  ));
}
