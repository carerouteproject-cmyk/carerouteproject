"use client";
/**
 * Joins the hero's city to the assistant: the van's route leaves the city from both ends,
 * the home and the pharmacy, the two roads meet at CareRoute's mark, and together they
 * draw the outline of the assistant's panel. Scrolling drives the drawing.
 *
 * Decorative: a plain SVG over the page that takes no clicks. With reduced motion it is
 * simply drawn.
 */
import { useEffect, useRef } from "react";
import { BLOCK_S, Projection, STOPS } from "./city/city-map";

/** A point in page pixels, relative to this element. */
type Point = readonly [x: number, y: number];

/** The streets the roads take out of the city: one block past the home and the pharmacy. */
const EXIT_STREET = 4 * BLOCK_S;
/** The radius of the roads' corners and of the panel's (--radius-lg). */
const CORNER = 34;
const PANEL_CORNER = 28;
/** How far the outline runs down the panel's sides before it fades out. */
const SIDES = 260;

/** Straight lines through the points, with rounded corners. */
function rounded(points: readonly Point[], radii: readonly number[]): string {
  let path = "";
  points.forEach(([x, y], index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (!before || !after) {
      path += `${before ? "L" : "M"}${x} ${y}`;
      return;
    }
    const near = (to: Point): Point => {
      const length = Math.hypot(to[0] - x, to[1] - y) || 1;
      const reach = Math.min(radii[index] ?? 0, length / 2) / length;
      return [x + (to[0] - x) * reach, y + (to[1] - y) * reach];
    };
    path += `L${near(before).join(" ")}Q${x} ${y} ${near(after).join(" ")}`;
  });
  return path;
}

/** Draws the roads for the page's current layout and tells how much of them to show. */
class Roads {
  private shown = 0;
  private frame = 0;
  /** The share of each road that lies before the panel. */
  private arrival = 1;
  /** Page positions between which scrolling draws the roads. */
  private from = 0;
  private to = 1;
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly resizing = new ResizeObserver(() => this.layout());

  constructor(
    private readonly root: HTMLElement,
    private readonly city: HTMLElement,
    private readonly panel: HTMLElement,
  ) {
    this.resizing.observe(document.body);
    window.addEventListener("scroll", this.follow, { passive: true });
  }

  /** Stop listening. */
  dispose(): void {
    this.resizing.disconnect();
    window.removeEventListener("scroll", this.follow);
    cancelAnimationFrame(this.frame);
  }

  /** Measure the city and the panel, and lay the roads between them. */
  private layout(): void {
    const origin = this.root.getBoundingClientRect();
    const city = this.city.getBoundingClientRect();
    const panel = this.panel.getBoundingClientRect();
    if (!city.width || !panel.width) return;
    const projection = new Projection(city.width, city.height);
    const dy = city.top - origin.top;
    const dx = city.left - origin.left;
    const top = panel.top - origin.top + 0.5;
    const center = panel.left - origin.left + panel.width / 2;
    const middle = (dy + city.height + top) / 2 - 4;

    [-1, 1].forEach((side, index) => {
      const stop = STOPS[side < 0 ? 0 : 2];
      const street: Point[] = [];
      const add = (s: number, t: number) => {
        const [x, y] = projection.point(s, t);
        street.push([x + dx, y + dy]);
      };
      add(stop.s, stop.t);
      add(side * EXIT_STREET, stop.t);
      // Start beside the stop's circle, not on it.
      const [[x0, y0], [x1, y1]] = street as [Point, Point];
      const gap = 12 / Math.hypot(x1 - x0, y1 - y0);
      street[0] = [x0 + (x1 - x0) * gap, y0 + (y1 - y0) * gap];
      // Down the street, as it curves over the sphere, until the city fades away.
      for (let t = stop.t + 0.03; t < 1; t += 0.03) {
        if (projection.point(side * EXIT_STREET, t)[1] > city.height * 0.9) break;
        add(side * EXIT_STREET, t);
      }
      // A narrow screen may put the street's end beyond its edge.
      const exit = Math.max(14, Math.min(origin.width - 14, street[street.length - 1]![0]));
      const bridge: Point[] = [...street, [exit, middle], [center, middle], [center, top]];
      const radii = bridge.map((_, at) => (at === 1 ? 12 : at < street.length ? 6 : CORNER));
      const edge = side < 0 ? panel.left - origin.left + 0.5 : panel.right - origin.left - 0.5;
      const road = rounded(bridge, radii);
      const outline = rounded([[center, top], [edge, top], [edge, top + SIDES]], [0, PANEL_CORNER, 0]);
      const [casing, line, light] = ["casing", "line", "light"].map(
        (part) => this.root.querySelectorAll<SVGPathElement>(`.road-${part}`)[index],
      );
      casing!.setAttribute("d", road);
      light!.setAttribute("d", road);
      line!.setAttribute("d", road + outline.replace("M", "L"));
      this.arrival = casing!.getTotalLength() / line!.getTotalLength();
    });

    const fade = this.root.querySelector("linearGradient")!;
    fade.setAttribute("y1", String(top + SIDES * 0.2));
    fade.setAttribute("y2", String(top + SIDES));
    this.root.style.setProperty("--mark-x", `${center}px`);
    this.root.style.setProperty("--mark-y", `${top}px`);

    const scrolled = window.scrollY + origin.top;
    this.from = scrolled + dy + city.height * 0.72 - window.innerHeight * 0.92;
    this.to = scrolled + top - window.innerHeight * 0.42;
    this.follow();
  }

  /** How much of the roads the scroll position asks for. */
  private target(): number {
    if (this.still) return 1;
    return Math.max(0, Math.min(1, (window.scrollY - this.from) / (this.to - this.from)));
  }

  private readonly follow = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.step);
  };

  /** Ease towards the target, so that a mouse wheel's jumps look smooth. */
  private readonly step = () => {
    const target = this.target();
    const rest = target - this.shown;
    this.shown = this.still || Math.abs(rest) < 0.002 ? target : this.shown + rest * 0.12;
    this.root.style.setProperty("--road", String(1 - this.shown));
    this.root.style.setProperty("--casing", String(1 - Math.min(1, this.shown / this.arrival)));
    this.root.dataset.arrived = String(this.shown >= this.arrival - 0.01);
    if (this.shown !== target) this.frame = requestAnimationFrame(this.step);
  };
}

export function CityToAssistant() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const city = document.querySelector<HTMLElement>(".city");
    const panel = document.querySelector<HTMLElement>(".board");
    if (!root.current || !city || !panel) return;
    const roads = new Roads(root.current, city, panel);
    return () => roads.dispose();
  }, []);

  return (
    <div className="roads" ref={root} aria-hidden="true">
      <svg className="roads-lines">
        <defs>
          <linearGradient id="roads-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--green)" />
            <stop offset="1" stopColor="var(--green)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Part by part, so that neither road's white casing covers the other road. */}
        {["casing", "line", "light"].map((part) =>
          ["home", "pharmacy"].map((side) => (
            <path
              key={part + side}
              className={`road-${part} from-${side}`}
              pathLength={1}
              stroke={part === "line" ? "url(#roads-fade)" : undefined}
            />
          )),
        )}
      </svg>
      <span className="roads-mark">
        <svg viewBox="0 0 32 32">
          <path d="M9 22h4c6 0 0-12 6-12h4" fill="none" stroke="#bfe8d4" strokeWidth="3" strokeLinecap="round" />
          <circle cx="9" cy="22" r="3" fill="#ffffff" />
          <circle cx="23" cy="10" r="3" fill="#ffffff" />
        </svg>
      </span>
    </div>
  );
}
