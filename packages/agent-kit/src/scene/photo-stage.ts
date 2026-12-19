/**
 * Plays what moves in a site's picture. Every thing was photographed along its path in a 3D
 * scene (scripts/scene-studio.mjs); a stage draws the right photograph in the right place on
 * a canvas over the empty picture.
 *
 * Plain 2D, so it looks and runs the same with or without a graphics card, and it rests
 * while the picture is off the screen. Each site extends it with what its picture shows.
 */

/** The photographs of one thing: their place on the sheet, and where each goes in the picture. */
export interface Thing {
  y: number;
  columns: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  at: number[][];
}

/** The layout file that comes with a sheet of photographs. */
export interface SheetLayout {
  width: number;
  height: number;
  things: Record<string, Thing>;
}

export abstract class PhotoStage {
  private clock: number;
  /** Seconds played, which never start over, for the trees. */
  private played = 0;
  private last = 0;
  private request = 0;
  private playing = false;
  private visible = true;
  /** Canvas pixels per pixel of the picture. */
  protected scale = 1;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly resizing: ResizeObserver;
  private readonly watching: IntersectionObserver;

  /**
   * @param canvas - The canvas over the empty picture, with the same proportions.
   * @param moving - The sheet of photographs, already loaded.
   * @param layout - Where each photograph is.
   * @param loop - Seconds of one full round.
   * @param stillAt - The moment the still picture shows, where the animation starts.
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly moving: HTMLImageElement,
    protected readonly layout: SheetLayout,
    private readonly loop: number,
    stillAt: number,
  ) {
    this.clock = stillAt;
    this.context = canvas.getContext("2d");
    // Observing reports the first size too, before the next paint.
    this.resizing = new ResizeObserver(() => this.resize());
    this.resizing.observe(canvas);
    this.watching = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1]?.isIntersecting ?? true;
      this.schedule();
    });
    this.watching.observe(canvas);
  }

  /**
   * Draw everything that moves, from the farthest to the nearest.
   *
   * @param c - The canvas, cleared and measured in the picture's pixels.
   * @param time - The moment of the round, in seconds.
   */
  protected abstract paint(c: CanvasRenderingContext2D, time: number): void;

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
    this.clock = (this.clock + elapsed) % this.loop;
    this.draw();
    this.request = requestAnimationFrame(this.tick);
  };

  /** Match the size on the page. More than two pixels per page pixel cannot be seen. */
  private resize(): void {
    const { layout } = this;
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
    this.level(c);
    c.globalAlpha = 1;
    c.clearRect(0, 0, this.layout.width, this.layout.height);
    this.paint(c, this.clock);
  }

  /** Measure the canvas in the picture's pixels. */
  private level(c: CanvasRenderingContext2D): void {
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  }

  /** Draw a thing at a share of its path: the nearest photograph, moved to the exact place. */
  protected put(c: CanvasRenderingContext2D, name: string, share: number, alpha = 1): void {
    if (alpha <= 0) return;
    const { y, columns, width, height, dx, dy, at } = this.layout.things[name]!;
    const exact = share * (at.length - 1);
    const before = at[Math.floor(exact)]!;
    const after = at[Math.ceil(exact)]!;
    const part = exact % 1;
    const frame = Math.round(exact);
    const left = before[0]! + (after[0]! - before[0]!) * part + dx;
    const top = before[1]! + (after[1]! - before[1]!) * part + dy;
    c.globalAlpha = alpha;
    c.drawImage(this.moving, (frame % columns) * width, y + Math.floor(frame / columns) * height, width, height, left, top, width, height);
    c.globalAlpha = 1;
  }

  /**
   * Draw a tree that leans in the wind, around the foot of its trunk.
   *
   * @param index - Gives each tree its own rhythm.
   */
  protected sway(c: CanvasRenderingContext2D, name: string, index: number): void {
    const { scale, played } = this;
    const y = this.layout.things[name]!.at[0]![1]!;
    const lean = 0.014 * Math.sin(played * 1.1 + index * 1.9) + 0.007 * Math.sin(played * 2.3 + index);
    c.setTransform(scale, 0, lean * scale, scale, -lean * y * scale, 0);
    this.put(c, name, 0);
    this.level(c);
  }
}
