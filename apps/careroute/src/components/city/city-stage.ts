/**
 * Runs the hero's city animation: draws the ground and the route, loads the city's
 * picture, moves the vehicles and places the labels.
 *
 * Everything is plain 2D, so it looks and runs the same on every computer, with or
 * without a graphics card, and never competes with the assistant.
 */
import { BLOCK_S, BLOCK_T, isPark, Projection, random, river, Route, STOPS, TILT } from "./city-map";
import { CityPicture } from "./city-picture";

/** Seconds of one full trip. */
const LOOP = 21.2;
/**
 * When each part of the story starts: the visitor asks, the doctor, the van and the
 * medicine are booked, the clinic moves the visit, the rest moves too, and the van leaves.
 */
const SCENES = [0, 2.4, 4.2, 6, 8.2, 11, 13.6] as const;
/** The label each part is about: a phone has room for one at a time. */
const FOCUS = [1, 1, 0, 2, 1, 0, 1] as const;
/** The part in which each label appears. */
const SHOWN_FROM = [2, 1, 3] as const;
/** When the van reaches each stop. */
const REACHED_AT = [0.3, 16.2, 19.4] as const;
const FADE_AT = 20.4;

/** The colors of the ground and the route, by day and by night. */
const DAY = {
  halo: ["#bfe8d4", "#d9f1e5aa", "#ffffff00"],
  street: "#e4e9e6",
  horizon: "#c9d6ce",
  pavement: "#f8faf8",
  block: "#eef3ef",
  park: "#cfe8da",
  bank: "#d7eadf",
  water: "#b4dcd8",
  ripple: "#ffffffb0",
  bridge: "#c3cec8",
  lane: "#ffffff",
  casing: "#ffffff",
  ahead: "#7fa797",
  route: "#0f4c3f",
  lamp: "",
};
const NIGHT: typeof DAY = {
  halo: ["#3a9c7d", "#1f5c4999", "#0b121000"],
  street: "#1c2825",
  horizon: "#3a5a4e",
  pavement: "#2b3a35",
  block: "#212e2a",
  park: "#1b3b2f",
  bank: "#23443b",
  water: "#143c44",
  ripple: "#a9e2dc45",
  bridge: "#40524b",
  lane: "#ffffff38",
  casing: "#0b1210",
  ahead: "#6f9f8d",
  route: "#7fe3ba",
  lamp: "#ffc977",
};

/** The elements the stage draws into. */
export interface StageElements {
  frame: HTMLElement;
  ground: HTMLCanvasElement;
  route: HTMLCanvasElement;
  solid: HTMLCanvasElement;
  labels: HTMLElement[];
  /** Told the part of the story that starts, from 0 to 6. */
  onScene: (scene: number) => void;
}

/** Ease in and out, from 0 to 1. */
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
/** Canvas pixels per page pixel; more than two cannot be seen. */
const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

export class CityStage {
  private projection = new Projection(1, 1);
  private ratio = 1;
  private readonly path = new Route();
  private clock: number;
  private scene = -1;
  private running = 0;
  private last = 0;
  private request = 0;
  private visible = true;
  private disposed = false;
  /** The buildings and the vehicles, once their images are here. */
  private picture: CityPicture | null = null;
  /** The page's theme: what is drawn now, and what was asked for last. */
  private colors = DAY;
  private night = false;
  private readonly resizing: ResizeObserver;
  private readonly labelling: ResizeObserver;
  private readonly watching: IntersectionObserver;

  /**
   * @param elements - The canvases and labels, already in the page.
   * @param paused - Start still, for visitors who prefer reduced motion. The still frame
   *   shows the finished trip.
   * @param night - Start with the night city, for dark mode.
   */
  constructor(
    private readonly elements: StageElements,
    private paused: boolean,
    night: boolean,
  ) {
    this.night = night;
    this.colors = night ? NIGHT : DAY;
    this.clock = paused ? 19.8 : 0;
    this.resizing = new ResizeObserver(() => this.resize());
    this.resizing.observe(elements.frame);
    // Larger text makes the labels wider: keep them inside the frame.
    this.labelling = new ResizeObserver(() => this.placeLabels());
    for (const label of elements.labels) this.labelling.observe(label);
    this.watching = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1]?.isIntersecting ?? true;
    });
    this.watching.observe(elements.frame);
    void this.loadPicture();
    this.request = requestAnimationFrame(this.tick);
  }

  /** Stop or continue the animation. */
  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Change between the day and the night city: fade out, swap the pictures, fade in. */
  setNight(night: boolean): void {
    if (night === this.night) return;
    this.night = night;
    const scene = this.elements.ground.parentElement;
    scene?.setAttribute("data-changing", "");
    const faded = new Promise((done) => setTimeout(done, 300));
    void this.loadPicture(faded).finally(() => {
      if (this.night === night) scene?.removeAttribute("data-changing");
    });
  }

  /** Release everything. */
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.request);
    this.resizing.disconnect();
    this.labelling.disconnect();
    this.watching.disconnect();
  }

  /** Load the city's images, and show them once `ready`. */
  private async loadPicture(ready?: Promise<unknown>): Promise<void> {
    const { frame, solid } = this.elements;
    const { night } = this;
    const radius = new Projection(frame.clientWidth, frame.clientHeight).radius * pixelRatio();
    try {
      const [picture] = await Promise.all([CityPicture.create(solid, radius, night), ready]);
      // The visitor may have changed the theme again meanwhile.
      if (this.disposed || night !== this.night) return;
      this.picture = picture;
    } catch {
      // The images did not load: the ground and the route still show.
      if (this.disposed || night !== this.night) return;
    }
    this.colors = night ? NIGHT : DAY;
    this.resize();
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
    this.ratio = pixelRatio();
    this.projection = new Projection(width, height);
    for (const canvas of [ground, route]) {
      canvas.width = width * this.ratio;
      canvas.height = height * this.ratio;
    }
    this.drawGround();
    this.picture?.resize(this.projection, this.ratio);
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
    const { colors } = this;
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    const halo = c.createRadialGradient(width / 2, top + radius, radius * 0.97, width / 2, top + radius, radius + 85);
    [0, 0.4, 1].forEach((at, index) => halo.addColorStop(at, colors.halo[index]!));
    c.fillStyle = halo;
    c.fillRect(0, 0, width, height);
    c.beginPath();
    c.arc(width / 2, top + radius, radius, 0, Math.PI * 2);
    c.fillStyle = colors.street;
    c.fill();
    c.strokeStyle = colors.horizon;
    c.stroke();

    for (let j = -6; j < 9; j++) {
      for (let i = -10; i < 10; i++) {
        const s = i * BLOCK_S;
        const t = j * BLOCK_T;
        if (this.projection.point(s + BLOCK_S / 2, t + BLOCK_T / 2)[2] <= 0) continue;
        this.patch(c, s + 0.0165, s + BLOCK_S - 0.0165, t + 0.0155, t + BLOCK_T - 0.0155, colors.pavement);
        this.patch(c, s + 0.021, s + BLOCK_S - 0.021, t + 0.02, t + BLOCK_T - 0.02, isPark(i, j) ? colors.park : colors.block);
      }
    }
    this.drawRiver(c);
    this.drawLanes(c);
    if (colors.lamp) this.drawLamps(c);
  }

  /** Street lamps: a soft light on every crossing. */
  private drawLamps(c: CanvasRenderingContext2D): void {
    const { radius } = this.projection;
    for (let j = -5; j < 9; j++) {
      for (let i = -9; i < 10; i++) {
        const [x, y, facing] = this.projection.point(i * BLOCK_S, j * BLOCK_T);
        if (facing <= 0.05) continue;
        const reach = radius * 0.026;
        const light = c.createRadialGradient(x, y, 0, x, y, reach);
        light.addColorStop(0, `${this.colors.lamp}4d`);
        light.addColorStop(1, `${this.colors.lamp}00`);
        c.fillStyle = light;
        c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
      }
    }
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
    for (const [half, color] of [[0.034, this.colors.bank], [0.028, this.colors.water]] as const) {
      c.beginPath();
      for (let t = -TILT + 0.02; t < 1; t += 0.02) c.lineTo(...this.xy(river(t) - half, t));
      for (let t = 1; t > -TILT + 0.02; t -= 0.02) c.lineTo(...this.xy(river(t) + half, t));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    c.strokeStyle = this.colors.ripple;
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
      this.patch(c, s - 0.05, s + 0.05, t - 0.0165, t + 0.0165, this.colors.bridge);
      this.patch(c, s - 0.05, s + 0.05, t - 0.0135, t + 0.0135, this.colors.street);
    }
  }

  private drawLanes(c: CanvasRenderingContext2D): void {
    c.strokeStyle = this.colors.lane;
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
    const { path, colors } = this;
    const travelled = leg(13.8, 16.2) * path.clinicAt + leg(17, 19.4) * (path.total - path.clinicAt);
    const fade = 1 - clamp((now - FADE_AT) / 0.8);

    const scene = SCENES.findLastIndex((start) => now >= start);
    if (scene !== this.scene) {
      this.scene = scene;
      this.elements.onScene(scene);
    }

    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.globalAlpha = 1;
    this.drawRoute(c, path.total, colors.casing, small ? 8 : 11);
    c.setLineDash([2, 7]);
    this.drawRoute(c, path.total, colors.ahead, 2);
    c.setLineDash([]);
    c.globalAlpha = fade;
    if (travelled > 0) this.drawRoute(c, travelled, colors.route, small ? 4 : 5);

    STOPS.forEach((stop, index) => {
      const reached = now > REACHED_AT[index]!;
      const [x, y] = this.xy(stop.s, stop.t);
      if (reached) {
        const ring = (now * 0.7) % 1;
        c.beginPath();
        c.ellipse(x, y, 9 + ring * 24, (9 + ring * 24) * 0.6, 0, 0, Math.PI * 2);
        c.strokeStyle = colors.route;
        c.globalAlpha = fade * 0.5 * (1 - ring);
        c.lineWidth = 2;
        c.stroke();
        c.globalAlpha = fade;
      }
      c.beginPath();
      c.arc(x, y, 6.5, 0, Math.PI * 2);
      c.fillStyle = reached ? colors.route : colors.casing;
      c.fill();
      c.strokeStyle = colors.route;
      c.lineWidth = 2.5;
      c.stroke();
      const shown = scene >= SHOWN_FROM[index]! && now < FADE_AT && (width > 760 || FOCUS[scene] === index);
      this.elements.labels[index]?.classList.toggle("on", shown);
    });

    const pose = path.pose(travelled);
    const size = (small ? 0.105 : 0.088) * Math.min(1, now / 0.5) * fade;
    this.picture?.render({ s: pose.s, t: pose.t, share: travelled / path.total, size }, this.running);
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
