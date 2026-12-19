/**
 * Plays what moves in the clinic's picture. Every thing was photographed along its path
 * (clinic-3d.ts, scripts/render-clinic.mjs); this draws the right photograph in the right
 * place on a canvas over the empty picture.
 *
 * Plain 2D, so it looks and runs the same with or without a graphics card, and it rests
 * while the picture is off the screen.
 */
import layout from "./clinic-moving.json";
import { LOOP, momentAt, STILL_AT, SWAYING } from "./clinic-moves";

/** The photographs of one thing: their place on the sheet, and where each goes in the picture. */
interface Thing {
  y: number;
  columns: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  at: number[][];
}
const THINGS = layout.things as Record<string, Thing>;

/** How much of the cabin shows through the glass. */
const THROUGH_GLASS = 0.85;

/** The images of one theme. */
export interface StageImages {
  moving: HTMLImageElement;
  glass: HTMLImageElement;
}

export class ClinicStage {
  private clock = STILL_AT;
  /** Seconds played, which never start over, for the trees. */
  private played = 0;
  private last = 0;
  private request = 0;
  private playing = false;
  private visible = true;
  private scale = 1;
  private readonly context: CanvasRenderingContext2D | null;
  /** Where the cabin is cut to the glass's shape. */
  private readonly cut = document.createElement("canvas");
  private readonly resizing: ResizeObserver;
  private readonly watching: IntersectionObserver;

  /**
   * @param canvas - The canvas over the empty picture, with the same proportions.
   * @param images - The theme's images, already loaded.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly images: StageImages,
  ) {
    this.context = canvas.getContext("2d");
    this.resizing = new ResizeObserver(() => this.resize());
    this.resizing.observe(canvas);
    this.watching = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1]?.isIntersecting ?? true;
      this.schedule();
    });
    this.watching.observe(canvas);
    this.resize();
  }

  /** Play or hold the animation. */
  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.schedule();
  }

  /** Release everything. */
  dispose(): void {
    this.playing = false;
    cancelAnimationFrame(this.request);
    this.resizing.disconnect();
    this.watching.disconnect();
  }

  /** Ask for the next frame, only while there is something to see. */
  private schedule(): void {
    cancelAnimationFrame(this.request);
    if (!this.playing || !this.visible) return;
    this.last = performance.now();
    this.request = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    const elapsed = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    this.played += elapsed;
    this.clock = (this.clock + elapsed) % LOOP;
    this.draw();
    this.request = requestAnimationFrame(this.tick);
  };

  /** Match the size on the page. More than two pixels per page pixel cannot be seen. */
  private resize(): void {
    const width = Math.min(layout.width, Math.round(this.canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
    if (!width) return;
    this.scale = width / layout.width;
    this.canvas.width = width;
    this.canvas.height = Math.round(layout.height * this.scale);
    this.draw();
  }

  private draw(): void {
    const c = this.context;
    if (!c) return;
    const { scale } = this;
    const now = momentAt(this.clock);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.globalAlpha = 1;
    c.clearRect(0, 0, layout.width, layout.height);

    // From the farthest to the nearest.
    this.drawLift(c, now.riding ? "riding" : "lift", now.lift);
    this.put(c, "doors", now.doors);
    SWAYING.forEach((name, index) => {
      const y = THINGS[name]!.at[0]![1]!;
      const lean = 0.014 * Math.sin(this.played * 1.1 + index * 1.9) + 0.007 * Math.sin(this.played * 2.3 + index);
      // Lean around the foot of the trunk.
      c.setTransform(scale, 0, lean * scale, scale, -lean * y * scale, 0);
      this.put(c, name, 0);
    });
    c.setTransform(scale, 0, 0, scale, 0, 0);
    for (const name of ["walker", "visitor", "van", "car"] as const) {
      c.globalAlpha = now[name].alpha;
      if (now[name].alpha > 0) this.put(c, name, now[name].share);
    }
  }

  /** Draw a thing at a share of its path: the nearest photograph, moved to the exact place. */
  private put(c: CanvasRenderingContext2D, name: string, share: number): void {
    const { y, columns, width, height, dx, dy, at } = THINGS[name]!;
    const exact = share * (at.length - 1);
    const before = at[Math.floor(exact)]!;
    const after = at[Math.ceil(exact)]!;
    const part = exact % 1;
    const frame = Math.round(exact);
    const left = before[0]! + (after[0]! - before[0]!) * part + dx;
    const top = before[1]! + (after[1]! - before[1]!) * part + dy;
    c.drawImage(this.images.moving, (frame % columns) * width, y + Math.floor(frame / columns) * height, width, height, left, top, width, height);
  }

  /** Draw the elevator's cabin, only where the glass can be seen. */
  private drawLift(c: CanvasRenderingContext2D, name: "lift" | "riding", share: number): void {
    const { at, dx, dy, width, height } = THINGS.lift!;
    const bottom = at[0]!;
    const top = at[at.length - 1]!;
    const x = Math.min(bottom[0]!, top[0]!) + dx;
    const y = top[1]! + dy;
    const w = Math.abs(bottom[0]! - top[0]!) + width;
    const h = bottom[1]! - top[1]! + height;
    const cut = this.cut.getContext("2d");
    if (!cut) return;
    this.cut.width = Math.ceil(w * this.scale);
    this.cut.height = Math.ceil(h * this.scale);
    cut.setTransform(this.scale, 0, 0, this.scale, -x * this.scale, -y * this.scale);
    this.put(cut, name, share);
    cut.globalCompositeOperation = "destination-in";
    cut.drawImage(this.images.glass, 0, 0, layout.width, layout.height);
    c.globalAlpha = THROUGH_GLASS;
    c.drawImage(this.cut, x, y, this.cut.width / this.scale, this.cut.height / this.scale);
    c.globalAlpha = 1;
  }
}
