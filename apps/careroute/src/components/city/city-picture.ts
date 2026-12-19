/**
 * The city as a picture, drawn with plain 2D: what visitors see until the 3D layer is
 * ready, and all the time on computers without a GPU.
 *
 * Both images are photographs of the 3D scene, taken by scripts/render-city.mjs. The
 * projection only scales with the sphere's radius, so one picture fits every screen.
 * Run that script again after changing city-3d.ts or city-map.ts.
 */
import cityImage from "./city.webp";
import vanImage from "./city-van.webp";
import type { Projection } from "./city-map";
import { PICTURE } from "./picture-format";

/** Download and decode an image. */
async function load(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  // Decoration: the assistant's files go first.
  image.fetchPriority = "low";
  image.src = source;
  await image.decode();
  return image;
}

/** A rectangle in canvas pixels. */
type Box = [x: number, y: number, width: number, height: number];

export class CityPicture {
  /** The canvas in the page, and a copy of the empty city to erase the van with. */
  private readonly canvas = document.createElement("canvas");
  private readonly empty = document.createElement("canvas");
  private projection: Projection | null = null;
  private ratio = 1;
  private vanAt: Box | null = null;

  private constructor(
    private readonly city: HTMLImageElement,
    private readonly van: HTMLImageElement,
    below: HTMLElement,
  ) {
    below.after(this.canvas);
  }

  /**
   * Load the images and add the picture to the page.
   * @param below - The element the picture goes right on top of.
   */
  static async create(below: HTMLElement): Promise<CityPicture> {
    const [city, van] = await Promise.all([load(cityImage.src), load(vanImage.src)]);
    return new CityPicture(city, van, below);
  }

  /** Match the page's projection and pixel ratio, and draw the buildings. */
  resize(projection: Projection, ratio: number): void {
    this.projection = projection;
    this.ratio = ratio;
    this.vanAt = null;
    const scale = (projection.radius / PICTURE.radius) * ratio;
    for (const canvas of [this.empty, this.canvas]) {
      canvas.width = projection.width * ratio;
      canvas.height = projection.height * ratio;
    }
    const c = this.empty.getContext("2d");
    if (!c) return;
    c.imageSmoothingQuality = "high";
    c.drawImage(
      this.city,
      (projection.width * ratio - PICTURE.width * scale) / 2,
      projection.top * ratio - PICTURE.top * scale,
      PICTURE.width * scale,
      PICTURE.height * scale,
    );
    this.canvas.getContext("2d")?.drawImage(this.empty, 0, 0);
  }

  /**
   * Move the van.
   * @param share - How much of the route it has driven, from 0 to 1.
   * @param size - The van's length, in sphere radii.
   */
  render(point: readonly [s: number, t: number], share: number, size: number): void {
    const c = this.canvas.getContext("2d");
    if (!c || !this.projection) return;
    if (this.vanAt) {
      c.clearRect(...this.vanAt);
      c.drawImage(this.empty, ...this.vanAt, ...this.vanAt);
      this.vanAt = null;
    }
    const { radius } = this.projection;
    const side = Math.round(PICTURE.cell * (radius / PICTURE.radius) * (size / PICTURE.vanSize) * this.ratio);
    if (side < 4) return;
    const [x, y] = this.projection.point(...point);
    const frame = Math.round(share * (PICTURE.frames - 1));
    // Whole pixels, so that erasing the van leaves no trace.
    const box: Box = [Math.round(x * this.ratio - side / 2), Math.round(y * this.ratio - side / 2), side, side];
    c.imageSmoothingQuality = "high";
    c.drawImage(
      this.van,
      (frame % PICTURE.columns) * PICTURE.cell,
      Math.floor(frame / PICTURE.columns) * PICTURE.cell,
      PICTURE.cell,
      PICTURE.cell,
      ...box,
    );
    this.vanAt = box;
  }

  /** Take the picture off the page. */
  dispose(): void {
    this.canvas.remove();
  }
}
