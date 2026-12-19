/**
 * Plays what moves in the clinic's picture (clinic-3d.ts, scripts/render-clinic.mjs): the
 * van, the visitor, the doors, the elevator behind its glass, a walker, a car and the trees.
 */
import { PhotoStage } from "@careroute/agent-kit/photo-stage";
import layout from "./clinic-moving.json";
import { LOOP, momentAt, STILL_AT, SWAYING } from "./clinic-moves";

/** How much of the cabin shows through the glass. */
const THROUGH_GLASS = 0.85;

export class ClinicStage extends PhotoStage {
  /** Where the cabin is cut to the glass's shape. */
  private readonly cut = document.createElement("canvas");

  /**
   * @param canvas - The canvas over the empty picture, with the same proportions.
   * @param moving - The theme's sheet of photographs, already loaded.
   * @param glass - The shape of the elevator's glass.
   */
  constructor(
    canvas: HTMLCanvasElement,
    moving: HTMLImageElement,
    private readonly glass: HTMLImageElement,
  ) {
    super(canvas, moving, layout, LOOP, STILL_AT);
  }

  protected override paint(c: CanvasRenderingContext2D, time: number): void {
    const now = momentAt(time);
    this.drawLift(c, now.riding ? "riding" : "lift", now.lift);
    this.put(c, "doors", now.doors);
    SWAYING.forEach((name, index) => this.sway(c, name, index));
    for (const name of ["walker", "visitor", "van", "car"] as const) this.put(c, name, now[name].share, now[name].alpha);
  }

  /** Draw the elevator's cabin, only where the glass can be seen. */
  private drawLift(c: CanvasRenderingContext2D, name: "lift" | "riding", share: number): void {
    const { at, dx, dy, width, height } = this.layout.things.lift!;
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
    cut.drawImage(this.glass, 0, 0, this.layout.width, this.layout.height);
    c.globalAlpha = THROUGH_GLASS;
    c.drawImage(this.cut, x, y, this.cut.width / this.scale, this.cut.height / this.scale);
    c.globalAlpha = 1;
  }
}
