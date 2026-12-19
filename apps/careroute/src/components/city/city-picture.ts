/**
 * The city itself: buildings, trees, the van and the traffic, drawn with plain 2D from
 * images. Every visitor gets this same version, with or without a graphics card.
 *
 * The images are photographs of the 3D scene in city-3d.ts, taken by
 * scripts/render-city.mjs. The projection only scales with the sphere's radius, so one
 * picture fits every screen. Run that script again after changing the scene.
 */
import cityImage from "./city.webp";
import cityLargeImage from "./city-large.webp";
import carsImage from "./city-cars.webp";
import carsLargeImage from "./city-cars-large.webp";
import frontImage from "./city-front.webp";
import carsNightImage from "./city-cars-night.webp";
import carsNightLargeImage from "./city-cars-night-large.webp";
import cityNightImage from "./city-night.webp";
import cityNightLargeImage from "./city-night-large.webp";
import vanNightImage from "./city-van-night.webp";
import vanNightLargeImage from "./city-van-night-large.webp";
import vanImage from "./city-van.webp";
import vanLargeImage from "./city-van-large.webp";
import { carAt, LANES, TRAFFIC, TRAVEL, type Projection } from "./city-map";
import { LARGE, PICTURE } from "./picture-format";

/** The images by theme, each in the standard and the large size. */
const DAY = { city: [cityImage, cityLargeImage], van: [vanImage, vanLargeImage], cars: [carsImage, carsLargeImage] } as const;
const NIGHT = { city: [cityNightImage, cityNightLargeImage], van: [vanNightImage, vanNightLargeImage], cars: [carsNightImage, carsNightLargeImage] } as const;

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

/** Where the van is, how much of its route it has driven (0 to 1), and its length in sphere radii. */
export interface VanPlace {
  s: number;
  t: number;
  share: number;
  size: number;
}

export class CityPicture {
  /** The city without vehicles, to erase them with, and a canvas to cut one car out. */
  private readonly empty = document.createElement("canvas");
  private readonly cutout = document.createElement("canvas");
  private projection: Projection | null = null;
  private ratio = 1;
  /** Canvas pixels per pixel of the standard images. */
  private scale = 1;
  private drawn: Box[] = [];

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly images: { city: HTMLImageElement; van: HTMLImageElement; cars: HTMLImageElement; front: HTMLImageElement },
    /** Image pixels per pixel of the standard images: 1 or LARGE. */
    private readonly detail: number,
  ) {}

  /**
   * Load the images that suit the screen.
   *
   * @param canvas - The canvas to draw in.
   * @param radius - The sphere's radius on this screen, in device pixels.
   * @param night - Load the night city.
   */
  static async create(canvas: HTMLCanvasElement, radius: number, night: boolean): Promise<CityPicture> {
    const large = radius > PICTURE.radius * 1.15;
    const size = large ? 1 : 0;
    const images = night ? NIGHT : DAY;
    const [city, van, cars, front] = await Promise.all([
      load(images.city[size].src),
      load(images.van[size].src),
      load(images.cars[size].src),
      load(frontImage.src),
    ]);
    return new CityPicture(canvas, { city, van, cars, front }, large ? LARGE : 1);
  }

  /** Match the page's projection and pixel ratio, and draw the buildings. */
  resize(projection: Projection, ratio: number): void {
    this.projection = projection;
    this.ratio = ratio;
    this.scale = (projection.radius / PICTURE.radius) * ratio;
    this.drawn = [];
    for (const canvas of [this.empty, this.canvas]) {
      canvas.width = projection.width * ratio;
      canvas.height = projection.height * ratio;
    }
    this.cutout.width = this.cutout.height = Math.ceil(PICTURE.cars.cell * this.scale);
    const c = this.empty.getContext("2d");
    if (!c) return;
    c.imageSmoothingQuality = "high";
    c.drawImage(this.images.city, ...this.origin(), PICTURE.width * this.scale, PICTURE.height * this.scale);
    this.canvas.getContext("2d")?.drawImage(this.empty, 0, 0);
  }

  /**
   * Draw the vehicles where they are now.
   *
   * @param van - The van's place.
   * @param time - The running time in seconds, which moves the traffic.
   */
  render(van: VanPlace, time: number): void {
    const c = this.canvas.getContext("2d");
    if (!c || !this.projection) return;
    for (const box of this.drawn) {
      c.clearRect(...box);
      c.drawImage(this.empty, ...box, ...box);
    }
    this.drawn = [];
    c.imageSmoothingQuality = "high";
    // From back to front: the van's streets lie between the two groups of cars.
    this.drawCars(c, time, (t) => t < van.t);
    this.drawVan(c, van);
    this.drawCars(c, time, (t) => t >= van.t);
  }

  /** The top left corner of the standard picture, in canvas pixels. */
  private origin(): [x: number, y: number] {
    const { width, top } = this.projection!;
    return [(width * this.ratio - PICTURE.width * this.scale) / 2, top * this.ratio - PICTURE.top * this.scale];
  }

  /** The square of a vehicle's cell, centered on a street point. */
  private square(s: number, t: number, side: number): Box {
    const [x, y] = this.projection!.point(s, t);
    return [x * this.ratio - side / 2, y * this.ratio - side / 2, side, side];
  }

  /** Remember the whole pixels to erase before the next frame. */
  private remember([x, y, width, height]: Box): void {
    const left = Math.floor(x) - 1;
    const top = Math.floor(y) - 1;
    this.drawn.push([left, top, Math.ceil(x + width) + 1 - left, Math.ceil(y + height) + 1 - top]);
  }

  private drawVan(c: CanvasRenderingContext2D, { s, t, share, size }: VanPlace): void {
    const { frames, columns, cell, size: pictured } = PICTURE.van;
    const side = cell * this.scale * (size / pictured);
    if (side < 4) return;
    const frame = Math.round(share * (frames - 1));
    const source = cell * this.detail;
    const box = this.square(s, t, side);
    c.drawImage(this.images.van, (frame % columns) * source, Math.floor(frame / columns) * source, source, source, ...box);
    this.remember(box);
  }

  /** Draw the cars of some streets, each cut to the part that no building hides. */
  private drawCars(c: CanvasRenderingContext2D, time: number, onStreet: (t: number) => boolean): void {
    const cut = this.cutout.getContext("2d");
    if (!cut) return;
    const { frames, cell } = PICTURE.cars;
    const side = cell * this.scale;
    const source = cell * this.detail;
    const [left, top] = this.origin();
    TRAFFIC.forEach((car, row) => {
      const { s, t, travel } = carAt(car, time);
      if (!onStreet(t) || this.projection!.point(s, t)[2] < 0.03) return;
      const box = this.square(s, t, side);
      const frame = Math.round((travel / TRAVEL) * (frames - 1));
      cut.globalCompositeOperation = "source-over";
      cut.clearRect(0, 0, this.cutout.width, this.cutout.height);
      cut.drawImage(this.images.cars, frame * source, row * source, source, source, 0, 0, side, side);
      cut.globalCompositeOperation = "destination-out";
      const shape = PICTURE.frontScale / this.scale;
      cut.drawImage(
        this.images.front,
        (box[0] - left) * shape,
        (box[1] - top) * shape + LANES.indexOf(car.lane) * PICTURE.height * PICTURE.frontScale,
        side * shape,
        side * shape,
        0,
        0,
        side,
        side,
      );
      c.drawImage(this.cutout, 0, 0, side, side, ...box);
      this.remember(box);
    });
  }
}
