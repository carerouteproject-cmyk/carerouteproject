/**
 * Runs the hero's city animation: draws the ground and the route in 2D, loads the 3D
 * layer, moves the van and places the labels.
 *
 * The scene is decoration, so it never competes with the assistant: the 3D layer loads
 * only after the chat has started. Without a GPU, or if the module is missing, simple 2D
 * buildings and van take its place.
 */
import type { City3D } from "./city-3d";
import { BLOCK_S, BLOCK_T, isPark, isQuiet, Projection, random, river, Route, STOPS, TILT } from "./city-map";

/** Seconds of one full trip. */
const LOOP = 13.5;
/** When each stop's label appears, and when the next one may replace it on a phone. */
const SHOW_AT = [0.3, 4.6, 9.4] as const;
const REPLACED_AT = [4.2, 9, LOOP] as const;
const FADE_AT = 12.7;
/** The longest wait for the assistant before loading the 3D layer, in milliseconds. */
const ASSISTANT_WAIT = 12_000;

/** A color for each visible face of a 2D block. */
interface BlockColors {
  roof: string;
  front: string;
  side: string;
  edge: string;
}
const PLAIN: BlockColors = { roof: "#ffffff", front: "#edf2ef", side: "#dde6e0", edge: "#b4c2ba" };
const LANDMARK: BlockColors = { roof: "#bfe8d4", front: "#0f4c3f", side: "#0b3a30", edge: "#0b3a30" };
const VAN: BlockColors = { roof: "#ffffff", front: "#17705c", side: "#0f4c3f", edge: "#0b3a30" };

/** Resolve once the assistant has started (see kit/assistant-mount.js), or after a while. */
function assistantStarted(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("careroute:assistant-ready", done);
      resolve();
    };
    const timer = setTimeout(done, ASSISTANT_WAIT);
    window.addEventListener("careroute:assistant-ready", done);
  });
}

/** The elements the stage draws into. */
export interface StageElements {
  frame: HTMLElement;
  ground: HTMLCanvasElement;
  route: HTMLCanvasElement;
  solid: HTMLCanvasElement;
  labels: HTMLElement[];
}

/** Ease in and out, from 0 to 1. */
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export class CityStage {
  private projection = new Projection(1, 1);
  private ratio = 1;
  private readonly path = new Route();
  private city: City3D | null = null;
  private clock: number;
  private running = 0;
  private last = 0;
  private request = 0;
  private visible = true;
  private disposed = false;
  /** True once the 3D layer is known to be unavailable. */
  private flat = false;
  private readonly resizing: ResizeObserver;
  private readonly watching: IntersectionObserver;

  /**
   * @param elements - The canvases and labels, already in the page.
   * @param paused - Start still, for visitors who prefer reduced motion. The still frame
   *   shows the finished trip.
   */
  constructor(
    private readonly elements: StageElements,
    private paused: boolean,
  ) {
    this.clock = paused ? 11 : 0;
    this.resizing = new ResizeObserver(() => this.resize());
    this.resizing.observe(elements.frame);
    this.watching = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1]?.isIntersecting ?? true;
    });
    this.watching.observe(elements.frame);
    void this.loadBuildings();
    this.request = requestAnimationFrame(this.tick);
  }

  /** Stop or continue the animation. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Release everything. */
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.request);
    this.resizing.disconnect();
    this.watching.disconnect();
    this.city?.dispose();
  }

  /** Load three.js and the buildings once the assistant has started. */
  private async loadBuildings(): Promise<void> {
    await assistantStarted();
    if (this.disposed) return;
    try {
      const { City3D } = await import("./city-3d");
      if (this.disposed) return;
      this.city = new City3D(this.elements.solid);
      this.resize();
    } catch {
      // No GPU or no module: the 2D buildings do the job.
      this.flat = true;
      this.resize();
    }
  }

  private readonly tick = (now: number) => {
    const elapsed = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && this.visible && !document.hidden) {
      this.running += elapsed;
      this.clock = (this.clock + elapsed) % LOOP;
      this.draw();
    }
    this.request = requestAnimationFrame(this.tick);
  };

  /** Match the frame's size and redraw everything. */
  private resize(): void {
    const { frame, ground, route } = this.elements;
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (!width || !height) return;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.projection = new Projection(width, height);
    for (const canvas of [ground, route]) {
      canvas.width = width * this.ratio;
      canvas.height = height * this.ratio;
    }
    this.drawGround();
    this.city?.resize(this.projection, this.ratio);
    this.placeLabels();
    this.draw();
  }

  /** Put each label above its building, inside the frame. */
  private placeLabels(): void {
    const { width } = this.projection;
    STOPS.forEach((stop, index) => {
      const label = this.elements.labels[index];
      if (!label) return;
      const [x, y] = this.projection.point(stop.s, stop.t - BLOCK_T / 2, stop.height);
      const left = Math.max(10, Math.min(width - label.offsetWidth - 10, x - label.offsetWidth / 2));
      label.style.transform = `translate(${left}px, ${y - label.offsetHeight - 16}px)`;
    });
  }

  // ---------------------------------------------------------------- the ground

  /** Draw the halo, blocks, river, bridges and lane marks. They change only with size. */
  private drawGround(): void {
    const c = this.elements.ground.getContext("2d");
    if (!c) return;
    const { width, height, radius, top } = this.projection;
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    const halo = c.createRadialGradient(width / 2, top + radius, radius * 0.97, width / 2, top + radius, radius + 85);
    halo.addColorStop(0, "#bfe8d4");
    halo.addColorStop(0.4, "#d9f1e5aa");
    halo.addColorStop(1, "#ffffff00");
    c.fillStyle = halo;
    c.fillRect(0, 0, width, height);
    c.beginPath();
    c.arc(width / 2, top + radius, radius, 0, Math.PI * 2);
    c.fillStyle = "#e4e9e6";
    c.fill();
    c.strokeStyle = "#c9d6ce";
    c.stroke();

    for (let j = -6; j < 9; j++) {
      for (let i = -10; i < 10; i++) {
        const s = i * BLOCK_S;
        const t = j * BLOCK_T;
        if (this.projection.point(s + BLOCK_S / 2, t + BLOCK_T / 2)[2] <= 0) continue;
        this.patch(c, s + 0.0165, s + BLOCK_S - 0.0165, t + 0.0155, t + BLOCK_T - 0.0155, "#f8faf8");
        this.patch(c, s + 0.021, s + BLOCK_S - 0.021, t + 0.02, t + BLOCK_T - 0.02, isPark(i, j) ? "#cfe8da" : "#eef3ef");
      }
    }
    this.drawRiver(c);
    this.drawLanes(c);
    if (this.flat) this.drawFlatBuildings(c);
  }

  /** The 2D buildings, from back to front. */
  private drawFlatBuildings(c: CanvasRenderingContext2D): void {
    for (let j = -6; j < 9; j++) {
      for (let i = -10; i < 10; i++) {
        const s = (i + 0.5) * BLOCK_S;
        const t = (j + 0.5) * BLOCK_T;
        if (this.projection.point(s, t)[2] < 0.1) continue;
        const stop = STOPS.find((each) => Math.abs(each.s - s) < 0.01 && Math.abs(each.t - BLOCK_T / 2 - t) < 0.01);
        if (stop) {
          this.block(c, s, t, 0.034, 0.026, stop.height, LANDMARK);
          continue;
        }
        if (isPark(i, j) || Math.abs(s - river(t)) < 0.085) continue;
        const low = isQuiet(i, j);
        for (const side of [-1, 1]) {
          const height = low ? 0.012 : 0.016 + random(i + side, j) * 0.045;
          this.block(c, s + side * 0.021, t, 0.015, 0.022, height, PLAIN);
        }
      }
    }
  }

  /** A box on the street, with its three visible faces. */
  private block(c: CanvasRenderingContext2D, s: number, t: number, halfS: number, halfT: number, height: number, colors: BlockColors): void {
    const [left, right, back, front] = [s - halfS, s + halfS, t - halfT, t + halfT];
    const inner = s < 0 ? right : left;
    const face = (color: string, corners: Array<[number, number, number]>) => {
      c.beginPath();
      for (const corner of corners) {
        const [x, y] = this.projection.point(...corner);
        c.lineTo(x, y);
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.stroke();
    };
    c.lineWidth = 1;
    c.lineJoin = "round";
    c.strokeStyle = colors.edge;
    face(colors.side, [[inner, back, 0], [inner, front, 0], [inner, front, height], [inner, back, height]]);
    face(colors.front, [[left, front, 0], [right, front, 0], [right, front, height], [left, front, height]]);
    face(colors.roof, [[left, back, height], [right, back, height], [right, front, height], [left, front, height]]);
  }

  /** Fill a patch between two street coordinates, following the sphere's curve. */
  private patch(c: CanvasRenderingContext2D, s0: number, s1: number, t0: number, t1: number, color: string): void {
    const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
    const corners: Array<[number, number]> = [
      ...steps.map((k): [number, number] => [s0 + (s1 - s0) * k, t0]),
      ...steps.map((k): [number, number] => [s1, t0 + (t1 - t0) * k]),
      ...steps.map((k): [number, number] => [s1 - (s1 - s0) * k, t1]),
      ...steps.map((k): [number, number] => [s0, t1 - (t1 - t0) * k]),
    ];
    c.beginPath();
    for (const [s, t] of corners) {
      const [x, y] = this.projection.point(s, t);
      c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  private drawRiver(c: CanvasRenderingContext2D): void {
    for (const [half, color] of [[0.034, "#d7eadf"], [0.028, "#b4dcd8"]] as const) {
      c.beginPath();
      for (let t = -TILT + 0.02; t < 1; t += 0.02) c.lineTo(...this.xy(river(t) - half, t));
      for (let t = 1; t > -TILT + 0.02; t -= 0.02) c.lineTo(...this.xy(river(t) + half, t));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    c.strokeStyle = "#ffffffb0";
    c.lineWidth = 1.2;
    for (let n = 0; n < 70; n++) {
      const t = -TILT + 0.05 + n * 0.02;
      const s = river(t) + (random(n, 4) - 0.5) * 0.034;
      c.beginPath();
      c.moveTo(...this.xy(s - 0.005, t));
      c.lineTo(...this.xy(s + 0.005, t));
      c.stroke();
    }
    for (let j = -5; j < 9; j++) {
      const t = j * BLOCK_T;
      const s = river(t);
      if (this.projection.point(s, t)[2] <= 0) continue;
      this.patch(c, s - 0.05, s + 0.05, t - 0.0165, t + 0.0165, "#c3cec8");
      this.patch(c, s - 0.05, s + 0.05, t - 0.0135, t + 0.0135, "#e4e9e6");
    }
  }

  private drawLanes(c: CanvasRenderingContext2D): void {
    c.strokeStyle = "#ffffff";
    c.lineWidth = 1.4;
    c.setLineDash([6, 7]);
    const street = (count: number, at: (k: number) => [number, number]) => {
      c.beginPath();
      for (let k = 0; k <= count; k++) {
        const [x, y, facing] = this.projection.point(...at(k));
        if (facing > 0) c.lineTo(x, y);
      }
      c.stroke();
    };
    for (let j = -5; j < 9; j++) street(60, (k) => [-1.2 + k * 0.04, j * BLOCK_T]);
    for (let i = -9; i < 10; i++) street(40, (k) => [i * BLOCK_S, -TILT + k * 0.04]);
    c.setLineDash([]);
  }

  /** The pixel of a street point. */
  private xy(s: number, t: number): [number, number] {
    const [x, y] = this.projection.point(s, t);
    return [x, y];
  }

  // ---------------------------------------------------------------- the trip

  /** Draw the route, the stops and the van at the current time. */
  private draw(): void {
    const c = this.elements.route.getContext("2d");
    if (!c) return;
    const { width, height } = this.projection;
    const small = width < 600;
    const now = this.clock;
    const leg = (from: number, to: number) => ease(clamp((now - from) / (to - from)));
    const { path } = this;
    const travelled = leg(1.2, 4.6) * path.clinicAt + leg(6, 9.4) * (path.total - path.clinicAt);
    const fade = 1 - clamp((now - FADE_AT) / 0.8);

    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.globalAlpha = 1;
    this.drawRoute(c, path.total, "#ffffff", small ? 8 : 11);
    c.setLineDash([2, 7]);
    this.drawRoute(c, path.total, "#7fa797", 2);
    c.setLineDash([]);
    c.globalAlpha = fade;
    if (travelled > 0) this.drawRoute(c, travelled, "#0f4c3f", small ? 4 : 5);

    STOPS.forEach((stop, index) => {
      const reached = now > SHOW_AT[index]!;
      const [x, y] = this.xy(stop.s, stop.t);
      if (reached) {
        const ring = (now * 0.7) % 1;
        c.beginPath();
        c.ellipse(x, y, 9 + ring * 24, (9 + ring * 24) * 0.6, 0, 0, Math.PI * 2);
        c.strokeStyle = `rgba(15, 76, 63, ${0.5 * (1 - ring)})`;
        c.lineWidth = 2;
        c.stroke();
      }
      c.beginPath();
      c.arc(x, y, 6.5, 0, Math.PI * 2);
      c.fillStyle = reached ? "#0f4c3f" : "#ffffff";
      c.fill();
      c.strokeStyle = "#0f4c3f";
      c.lineWidth = 2.5;
      c.stroke();
      // A phone has room for one label at a time.
      const shown = reached && now < FADE_AT && (width > 760 || now < REPLACED_AT[index]!);
      this.elements.labels[index]?.classList.toggle("on", shown);
    });

    const { point } = path.at(travelled);
    if (this.city) {
      const ahead = path.at(Math.max(0.006, travelled + 0.006)).point;
      const behind = path.at(Math.min(path.total - 0.006, travelled - 0.006)).point;
      this.city.render(
        {
          s: point[0],
          t: point[1],
          headingS: ahead[0] - behind[0],
          headingT: ahead[1] - behind[1],
          travelled,
          size: (small ? 0.105 : 0.088) * Math.min(1, now / 0.5) * fade,
        },
        this.running,
      );
    } else {
      const ahead = path.at(travelled + 0.006).point;
      const across = Math.abs(ahead[0] - point[0]) >= Math.abs(ahead[1] - point[1]);
      const size = small ? 1.5 : 1;
      this.block(c, point[0], point[1], (across ? 0.024 : 0.011) * size, (across ? 0.011 : 0.024) * size, 0.022 * size, VAN);
    }
    c.globalAlpha = 1;
  }

  /** Draw the route from home up to a distance. */
  private drawRoute(c: CanvasRenderingContext2D, distance: number, color: string, width: number): void {
    const { point, next } = this.path.at(distance);
    c.beginPath();
    for (const [s, t] of [...this.path.path.slice(0, next), point]) c.lineTo(...this.xy(s, t));
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = color;
    c.stroke();
  }
}
