/**
 * Plays what moves in the city's picture (city-3d.ts, scripts/render-rides.mjs): the van
 * with its ramp, the visitor, two cars, a walker, a boat and the trees.
 */
import { PhotoStage } from "@careroute/agent-kit/photo-stage";
import { LOOP, momentAt, STILL_AT } from "./city-moves";
import layout from "./city-moving.json";

export class CityStage extends PhotoStage {
  /**
   * @param canvas - The canvas over the empty picture, with the same proportions.
   * @param moving - The theme's sheet of photographs, already loaded.
   */
  constructor(canvas: HTMLCanvasElement, moving: HTMLImageElement) {
    super(canvas, moving, layout, LOOP, STILL_AT);
  }

  protected override paint(c: CanvasRenderingContext2D, time: number): void {
    const now = momentAt(time);
    this.sway(c, "tree0", 0);
    this.sway(c, "tree1", 1);
    for (const name of ["blue", "yellow", "walker", "boat"] as const) this.put(c, name, now[name].share, now[name].alpha);
    if (now.ramp === null) this.put(c, "van", now.van.share, now.van.alpha);
    else this.put(c, "ramp", now.ramp);
    this.put(c, "visitor", now.visitor.share, now.visitor.alpha);
    // These stand between the front avenue and the viewer.
    for (const index of [2, 3, 4]) this.sway(c, `tree${index}`, index);
  }
}
