/**
 * Runs in the browser page that scene-studio.mjs opens: takes the photographs of what moves
 * in a 3D scene and packs them into one sheet per theme, both with the same layout.
 */

/** An empty canvas. */
export const sheet = (width, height) => Object.assign(document.createElement("canvas"), { width, height });

/** Send an image (a canvas) or a text back to the script. */
export const send = async (name, body) =>
  fetch("/" + name, { method: "POST", body: typeof body === "string" ? body : await new Promise((done) => body.toBlob(done)) });

/**
 * Photograph one thing along its path.
 *
 * @param {HTMLCanvasElement} canvas - What the scene draws on.
 * @param {number} size - Side of each square photograph.
 * @param {number} count - How many photographs.
 * @param {(share: number) => {x: number, y: number}} shoot - Takes one, at a share of the path.
 */
export function take(canvas, size, count, shoot) {
  return Array.from({ length: count }, (_, index) => {
    const at = shoot(count > 1 ? index / (count - 1) : 0);
    const copy = sheet(size, size);
    copy.getContext("2d", { willReadFrequently: true }).drawImage(canvas, 0, 0);
    return { ...at, copy };
  });
}

/** The smallest box that holds the thing in all its photographs. */
function bounds(copies, size) {
  let [left, top, right, bottom] = [size, size, 0, 0];
  for (const copy of copies) {
    const { data } = copy.getContext("2d").getImageData(0, 0, size, size);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 4) continue;
      const x = ((i - 3) / 4) % size;
      const y = Math.floor((i - 3) / 4 / size);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return { left: left - 1, top: top - 1, width: right - left + 2, height: bottom - top + 2 };
}

/**
 * Pack every thing's photographs and send "<name>-day-moving", "<name>-night-moving" and
 * the layout that says where each one is.
 *
 * @param {string} name - The scene's name.
 * @param {{day: object, night: object}} themes - Each theme's photographs, by thing.
 * @param {{size: number, across: number, width: number, height: number}} options - Side of a
 *   photograph, width of the sheet, and the size of the whole picture.
 */
export async function pack(name, themes, { size, across, width, height }) {
  const layout = {};
  let y = 0;
  for (const key of Object.keys(themes.day)) {
    const box = bounds([...themes.day[key], ...themes.night[key]].map((shot) => shot.copy), size);
    const columns = Math.min(themes.day[key].length, Math.floor(across / box.width));
    layout[key] = { y, columns, width: box.width, height: box.height, dx: box.left - size / 2, dy: box.top - size / 2, at: themes.day[key].map((shot) => [shot.x, shot.y]), box };
    y += box.height * Math.ceil(themes.day[key].length / columns);
  }
  for (const [theme, shots] of Object.entries(themes)) {
    const target = sheet(across, y);
    const c = target.getContext("2d");
    for (const [key, { box, columns, y: top }] of Object.entries(layout))
      shots[key].forEach(({ copy }, index) =>
        c.drawImage(copy, box.left, box.top, box.width, box.height, (index % columns) * box.width, top + Math.floor(index / columns) * box.height, box.width, box.height),
      );
    await send(`${name}-${theme}-moving`, target);
  }
  for (const item of Object.values(layout)) delete item.box;
  await send(`${name}-moving.json`, JSON.stringify({ width, height, things: layout }));
}
