/**
 * Cut the pharmacy's capsule photo into the pieces its page moves: the cap, the body, its
 * front wall and three layers of grains, each on a transparent background and in the same frame. Run it
 * after changing the photo (apps/pharmacy/src/components/photos/capsule.jpeg, which is
 * too large for the repository):
 *
 *   node scripts/cut-capsule.mjs
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const FOLDER = fileURLToPath(new URL("../apps/pharmacy/src/components/photos/", import.meta.url));

/** The part of the photo the pieces keep, in thousandths of its width, like every measure here. */
const FRAME = { left: 290, top: 35, width: 420, height: 600 };
/** The capsule stands straight, so each half is the same at both sides of this line. */
const AXIS = 500;
/**
 * The capsule's outline: how far its edge is from the axis at each height. It was measured
 * on the bright left side, because on the right its shade is the same as the background.
 */
const OUTLINE = {
  cap: [[54.8, 0], [56, 12], [57, 15.6], [58, 19.6], [60, 24.4], [63, 29.8], [67, 35.9], [72, 42], [80, 48.7], [90, 54.3], [100, 57.5], [110, 59], [125, 58.6], [150, 59.7], [180, 60.1], [209, 60.1], [212, 58.5], [214, 55], [216, 49.5], [218, 40.3], [219, 31.5], [220, 23], [221, 10], [221.4, 0]],
  body: [[430.4, 0], [431, 20], [432, 32], [433, 40.5], [434, 45.5], [436, 52.5], [438, 56.9], [440, 59.8], [443, 60.5], [450, 60.1], [500, 59.7], [540, 59.3], [560, 58.9], [570, 58.5], [580, 56.5], [590, 52.5], [600, 46.5], [610, 36], [615, 29.2], [618, 22.8], [620, 16], [622, 8], [623, 0]],
};
/**
 * The body's opening, an ellipse. The wall in front of it is also a piece of its own: when
 * the capsule is closed it goes over the cap, which hides the cap's opening.
 */
const OPENING = { middle: 443.5, height: 13.6, width: 60.5 };
/** How far inside its outline the capsule is cut, to leave the background's glow out. */
const INSET = 0.7;
/** How different from the background a grain is when it starts to show, and when it is solid. */
const FAINT = 12;
const SOLID = 46;
/** The height of the pieces, about twice what the page shows. */
const HEIGHT = 1200;

const { data, info } = await sharp(`${FOLDER}capsule.jpeg`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
const unit = width / 1000;

/** Solve a small linear system by elimination. */
function solve(rows) {
  for (let i = 0; i < rows.length; i += 1) {
    const pivot = rows.slice(i).reduce((best, row) => (Math.abs(row[i]) > Math.abs(best[i]) ? row : best));
    rows.splice(rows.indexOf(pivot), 1);
    rows.splice(i, 0, pivot);
    for (const row of rows) {
      if (row === pivot) continue;
      const ratio = row[i] / pivot[i];
      for (let j = i; j < row.length; j += 1) row[j] -= ratio * pivot[j];
    }
  }
  return rows.map((row, i) => row.at(-1) / row[i]);
}

/** The background is not quite even: fit a smooth surface to what surrounds the capsule. */
const terms = (x, y) => [1, x, y, x * x, x * y, y * y];
const background = [0, 1, 2].map((channel) => {
  const sums = Array.from({ length: 6 }, () => new Array(7).fill(0));
  for (let y = 0; y < height; y += 16) {
    for (let x = 0; x < width; x += 16) {
      if (x > 270 * unit && x < 730 * unit) continue;
      const values = terms(x / width, y / height);
      const color = data[(y * width + x) * 3 + channel];
      values.forEach((a, i) => {
        values.forEach((b, j) => (sums[i][j] += a * b));
        sums[i][6] += a * color;
      });
    }
  }
  return solve(sums);
});

/** How far a half's edge is from the axis at a height, or -1 above and below it. */
function edgeAt(outline, y) {
  const next = outline.findIndex(([at]) => at >= y);
  if (next < 1) return -1;
  const [[fromY, from], [toY, to]] = [outline[next - 1], outline[next]];
  return from + ((to - from) * (y - fromY)) / (toY - fromY) - INSET;
}

const size = {
  left: Math.round(FRAME.left * unit),
  top: Math.round(FRAME.top * unit),
  width: Math.round(FRAME.width * unit),
  height: Math.round(FRAME.height * unit),
};
const blank = () => Buffer.alloc(size.width * size.height * 4);
const pieces = { cap: blank(), body: blank(), front: blank(), heart: blank(), near: blank(), far: blank() };

/** Write one pixel of a piece. */
function paint(piece, at, color, opacity) {
  color.forEach((value, i) => (piece[at * 4 + i] = Math.min(255, Math.max(0, Math.round(value)))));
  piece[at * 4 + 3] = Math.round(opacity * 255);
}

/** The grains, before they are shared out: their color and how solid each pixel is. */
const grains = blank();
for (let row = 0; row < size.height; row += 1) {
  for (let column = 0; column < size.width; column += 1) {
    const x = column + size.left;
    const y = row + size.top;
    const at = row * size.width + column;
    const color = [...data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)];
    const fromAxis = Math.abs(x / unit - AXIS);
    let nearCapsule = false;
    for (const name of ["cap", "body"]) {
      const edge = edgeAt(OUTLINE[name], y / unit);
      if (edge < 0) continue;
      // The edge fades over one pixel, so it is not jagged.
      const opacity = Math.min(1, Math.max(0, (edge - fromAxis) * unit + 0.5));
      if (opacity > 0) paint(pieces[name], at, color, opacity);
      const down = (y / unit - OPENING.middle) / OPENING.height;
      const inFront = down > 0 && Math.hypot(fromAxis / OPENING.width, down) > 1;
      if (name === "body" && opacity > 0 && inFront) paint(pieces.front, at, color, opacity);
      nearCapsule ||= fromAxis < edge + 3;
    }
    // The shade under the cap and around the rim is not a grain.
    const rim = fromAxis < 62 && ((y / unit > 215 && y / unit < 224) || (y / unit > 427 && y / unit < 432));
    if (nearCapsule || rim || y / unit < 190 || y / unit > 470) continue;
    const values = terms(x / width, y / height);
    const behind = background.map((weights) => weights.reduce((sum, weight, i) => sum + weight * values[i], 0));
    const distance = Math.hypot(...color.map((value, i) => value - behind[i]));
    const opacity = Math.min(1, Math.max(0, (distance - FAINT) / (SOLID - FAINT)));
    // Take the background out of half-transparent edges, so they suit any color behind.
    if (opacity > 0) paint(grains, at, color.map((value, i) => (value - behind[i] * (1 - opacity)) / opacity), opacity);
  }
}

// Share out the grains: those that touch are the heart, and the loose ones go by turns to
// two layers, so the page can throw some farther than others.
const groups = [];
const seen = new Uint8Array(size.width * size.height);
for (let start = 0; start < seen.length; start += 1) {
  if (seen[start] || grains[start * 4 + 3] === 0) continue;
  const group = [start];
  seen[start] = 1;
  for (let i = 0; i < group.length; i += 1) {
    for (const next of [group[i] - 1, group[i] + 1, group[i] - size.width, group[i] + size.width]) {
      if (next < 0 || next >= seen.length || seen[next] || grains[next * 4 + 3] === 0) continue;
      seen[next] = 1;
      group.push(next);
    }
  }
  groups.push(group);
}
groups.sort((a, b) => b.length - a.length);
groups.forEach((group, index) => {
  const piece = index === 0 ? pieces.heart : index % 2 ? pieces.near : pieces.far;
  for (const at of group) grains.copy(piece, at * 4, at * 4, at * 4 + 4);
});

for (const [name, pixels] of Object.entries(pieces)) {
  const { size: bytes } = await sharp(pixels, { raw: { width: size.width, height: size.height, channels: 4 } })
    .resize({ height: HEIGHT })
    .webp({ quality: 74, alphaQuality: 70, effort: 6 })
    .toFile(`${FOLDER}capsule-${name}.webp`);
  console.log(`capsule-${name}.webp: ${Math.round(bytes / 1024)} KB`);
}
