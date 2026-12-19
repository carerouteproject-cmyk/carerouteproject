"use client";
/**
 * A figure that counts up from zero when it comes into view. The server sends the final
 * figure, and screen readers always get that one. With reduced motion it does not move.
 */
import { useEffect, useRef } from "react";

/** How long the count takes, in milliseconds. */
const DURATION = 1800;

/** @param props.value - The final figure as text, such as "18,400" or "4.9". */
export function CountUp({ value }: { value: string }) {
  const shown = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = shown.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = Number(value.replaceAll(",", ""));
    const decimals = value.split(".")[1]?.length ?? 0;
    const write = (amount: number) =>
      (element.textContent = amount.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
    let request = 0;
    const watching = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      watching.disconnect();
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const share = Math.min(1, (now - start) / DURATION);
        if (share === 1) {
          element.textContent = value;
          return;
        }
        write(target * (1 - (1 - share) ** 4));
        request = requestAnimationFrame(step);
      };
      request = requestAnimationFrame(step);
    });
    write(0);
    watching.observe(element);
    return () => {
      watching.disconnect();
      cancelAnimationFrame(request);
      element.textContent = value;
    };
  }, [value]);

  return (
    <span className="count">
      <span className="visually-hidden">{value}</span>
      {/* An unseen copy keeps the final width, so nothing beside it moves. */}
      <span className="count-room" aria-hidden="true">
        {value}
      </span>
      <span className="count-shown" aria-hidden="true" ref={shown}>
        {value}
      </span>
    </span>
  );
}
