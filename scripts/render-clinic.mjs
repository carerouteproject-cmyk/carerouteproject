/**
 * Photograph the clinic's 3D scene: writes the building by day and by night, and everything
 * that moves in it, next to the scene's code. The site shows only these images. Run it after
 * changing clinic-3d.ts or clinic-moves.ts:
 *
 *   node scripts/render-clinic.mjs
 *
 * It opens the scene in headless Chrome (set CHROME_PATH if it is not found), like
 * scripts/render-city.mjs. The page posts the images back to a small local server.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";

const folder = fileURLToPath(new URL("../apps/clinic/src/components/scene/", import.meta.url));

/** Size of the pictures, in pixels: twice what the page shows on a wide screen. */
const WIDTH = 1800;
const HEIGHT = 1240;

/** Width of the sheets with everything that moves. */
const SHEET = 3000;

/** Runs in the page: the pictures by day and by night, then one sheet of what moves in each. */
const PAGE = `
import { openClinic, SHOT } from "./clinic-3d";
import { PATHS, SWAYING } from "./clinic-moves";
const sheet = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
const send = async (name, body) =>
  fetch("/" + name, { method: "POST", body: typeof body === "string" ? body : await new Promise((done) => body.toBlob(done)) });

/** Photograph everything. Returns each moving thing's photographs. */
async function photograph(night) {
  const canvas = document.createElement("canvas");
  const name = "clinic-" + (night ? "night" : "day");
  const clinic = openClinic(canvas, ${WIDTH}, ${HEIGHT}, night);
  clinic.still();
  await send(name, canvas);
  clinic.empty();
  await send(name + "-empty", canvas);
  const shots = {};
  const take = (key, count, shoot) => {
    shots[key] = Array.from({ length: count }, (_, index) => {
      const at = shoot(count > 1 ? index / (count - 1) : 0);
      const copy = sheet(SHOT, SHOT);
      copy.getContext("2d", { willReadFrequently: true }).drawImage(canvas, 0, 0);
      return { ...at, copy };
    });
  };
  for (const [key, { frames }] of Object.entries(PATHS)) take(key, frames, (share) => clinic.mover(key, share));
  take("doors", 12, (share) => clinic.doors(share));
  take("lift", 12, (share) => clinic.lift(share, false));
  take("riding", 12, (share) => clinic.lift(share, true));
  SWAYING.forEach((key, index) => take(key, 1, () => clinic.tree(index)));
  if (!night) {
    clinic.glass();
    await send("clinic-glass", canvas);
  }
  clinic.dispose();
  return shots;
}

/** The smallest box that holds the thing in all its photographs. */
function bounds(copies) {
  let [left, top, right, bottom] = [SHOT, SHOT, 0, 0];
  for (const copy of copies) {
    const { data } = copy.getContext("2d").getImageData(0, 0, SHOT, SHOT);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 4) continue;
      const x = ((i - 3) / 4) % SHOT;
      const y = Math.floor((i - 3) / 4 / SHOT);
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
  }
  if (left === 0 || top === 0 || right === SHOT || bottom === SHOT) console.warn("cut");
  return { left: left - 1, top: top - 1, width: right - left + 2, height: bottom - top + 2 };
}

async function all() {
  const themes = { day: await photograph(false), night: await photograph(true) };
  // Both sheets have the same layout.
  const layout = {};
  let y = 0;
  for (const key of Object.keys(themes.day)) {
    const box = bounds([...themes.day[key], ...themes.night[key]].map((shot) => shot.copy));
    const columns = Math.min(themes.day[key].length, Math.floor(${SHEET} / box.width));
    layout[key] = { y, columns, width: box.width, height: box.height, dx: box.left - SHOT / 2, dy: box.top - SHOT / 2, at: themes.day[key].map((shot) => [shot.x, shot.y]), box };
    y += box.height * Math.ceil(themes.day[key].length / columns);
  }
  for (const [theme, shots] of Object.entries(themes)) {
    const target = sheet(${SHEET}, y);
    const c = target.getContext("2d");
    for (const [key, { box, columns, y: top }] of Object.entries(layout))
      shots[key].forEach(({ copy }, index) =>
        c.drawImage(copy, box.left, box.top, box.width, box.height, (index % columns) * box.width, top + Math.floor(index / columns) * box.height, box.width, box.height));
    await send("clinic-" + theme + "-moving", target);
  }
  for (const item of Object.values(layout)) delete item.box;
  await send("layout", JSON.stringify({ width: ${WIDTH}, height: ${HEIGHT}, things: layout }));
}
all()
  .then(() => fetch("/done", { method: "POST" }))
  .catch((error) => fetch("/failed", { method: "POST", body: String(error.stack) }));
`;

const bundle = await build({
  stdin: { contents: PAGE, resolveDir: folder, loader: "js" },
  bundle: true,
  format: "esm",
  write: false,
});
const chrome = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((path) => path && existsSync(path));
if (!chrome) throw new Error("Chrome was not found. Set CHROME_PATH.");

let browser;
const finish = (message, code) => {
  console.log(message);
  browser?.kill();
  process.exit(code);
};
const server = createServer(async (request, response) => {
  if (request.method === "GET") {
    const script = request.url === "/page.js";
    response.setHeader("Content-Type", script ? "text/javascript" : "text/html");
    response.end(script ? bundle.outputFiles[0].text : '<!doctype html><script type="module" src="/page.js"></script>');
    return;
  }
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const name = request.url.slice(1);
  if (name === "failed") finish(Buffer.concat(chunks).toString(), 1);
  if (/^clinic-[a-z-]+$/.test(name)) {
    const { size } = await sharp(Buffer.concat(chunks)).webp({ quality: name.endsWith("-moving") ? 68 : 80, alphaQuality: 85, effort: 5 }).toFile(`${folder}${name}.webp`);
    console.log(`${name}.webp: ${Math.round(size / 1024)} KB`);
  }
  if (name === "layout") writeFileSync(`${folder}clinic-moving.json`, `${Buffer.concat(chunks)}\n`);
  response.end();
  if (name === "done") finish("Done.", 0);
});
server.listen(0, "127.0.0.1", () => {
  const profile = mkdtempSync(join(tmpdir(), "render-clinic-"));
  browser = spawn(chrome, ["--headless=new", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
});
setTimeout(() => finish("Timed out.", 1), 300_000);
