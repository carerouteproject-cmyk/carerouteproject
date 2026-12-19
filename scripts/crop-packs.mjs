/**
 * Prepare the photos of the pharmacy's products for its page: crop them and, where several
 * products come in the same pack, give each its own color. Run it after changing a photo
 * in apps/pharmacy/src/components/photos (the originals are too large for the repository):
 *
 *   node scripts/crop-packs.mjs
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const FOLDER = fileURLToPath(new URL("../apps/pharmacy/src/components/photos/", import.meta.url));

/** The side of the page's photos, in pixels. */
const SIDE = 800;

/** How much of a pixel belongs to the box's band: it is much darker than what surrounds it. */
const isBand = (red, green, blue) => (135 - (red * 3 + green * 6 + blue) / 10) / 35;
/** How much of a pixel belongs to the bottle's cap: it is the only blue thing. */
const isCap = (red, green, blue) => (blue - red - 8) / 20;

/**
 * Each photo: the square the page shows ("start" and "size" are fractions of its side) and,
 * for a pack that several products share, the part to color ("area"), how to tell it from
 * what is beside it ("part"), and the colors. A color that is null keeps the photo's own.
 */
const PHOTOS = [
  { from: "vitamin-d.jpeg", name: "jar", start: 0.13, size: 0.74 },
  { from: "gel.jpeg", name: "tube", start: 0.06, size: 0.88 },
  { from: "monitor.jpeg", name: "monitor", start: 0.03, size: 0.94 },
  // Its light is yellower than the others': a little more green and blue match them.
  { from: "organizer.png", name: "organizer", start: 0, size: 1, light: [1, 1.025, 1.13] },
  {
    from: "paracetamol.jpeg",
    name: "box",
    start: 0.13,
    size: 0.74,
    area: { left: 0.307, right: 0.69, top: 0.618, bottom: 0.814 },
    part: isBand,
    colors: { olive: null, clay: [146, 84, 58], ochre: [168, 126, 52], plum: [98, 54, 70], slate: [62, 86, 104], teal: [58, 112, 106] },
  },
  {
    from: "drops.jpeg",
    name: "drops",
    start: 0.06,
    size: 0.88,
    area: { left: 0.41, right: 0.59, top: 0.14, bottom: 0.395 },
    part: isCap,
    colors: { blue: null, plum: [124, 76, 94] },
  },
];

const lightness = (pixels, at) => (pixels[at] * 3 + pixels[at + 1] * 6 + pixels[at + 2]) / 10;

/** Color a part of a photo. Its light and shade stay, in the new color. */
function recolor(data, side, { area, part }, color) {
  const pixels = Buffer.from(data);
  const places = [];
  let sum = 0;
  let weight = 0;
  for (let y = Math.round(side * area.top); y < side * area.bottom; y += 1) {
    for (let x = Math.round(side * area.left); x < side * area.right; x += 1) {
      const at = (y * side + x) * 3;
      const amount = Math.min(1, Math.max(0, part(data[at], data[at + 1], data[at + 2])));
      if (amount === 0) continue;
      places.push([at, amount]);
      sum += lightness(data, at) * amount;
      weight += amount;
    }
  }
  for (const [at, amount] of places) {
    const shade = lightness(data, at) / (sum / weight);
    for (let i = 0; i < 3; i += 1) pixels[at + i] = Math.min(255, Math.round(data[at + i] * (1 - amount) + color[i] * shade * amount));
  }
  return pixels;
}

for (const photo of PHOTOS) {
  const { data, info } = await sharp(FOLDER + photo.from).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const side = info.width;
  const start = Math.round(side * photo.start);
  const size = Math.round(side * photo.size);
  for (const [variant, color] of Object.entries(photo.colors ?? { "": null })) {
    const pixels = color ? recolor(data, side, photo, color) : data;
    const name = variant ? `${photo.name}-${variant}` : photo.name;
    const { size: bytes } = await sharp(pixels, { raw: { width: side, height: side, channels: 3 } })
      .extract({ left: start, top: start, width: size, height: size })
      .linear(photo.light ?? [1, 1, 1], [0, 0, 0])
      .resize(SIDE)
      .webp({ quality: 80 })
      .toFile(`${FOLDER}${name}.webp`);
    console.log(`${name}.webp: ${Math.round(bytes / 1024)} KB`);
  }
}
