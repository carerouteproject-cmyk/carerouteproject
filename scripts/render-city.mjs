/**
 * Photograph CareRoute's 3D city: writes the city*.webp images next to the scene's code.
 * The site shows only these images. Run it after changing city-3d.ts or city-map.ts:
 *
 *   node scripts/render-city.mjs
 *
 * It opens the scene in headless Chrome (set CHROME_PATH if it is not found). The page
 * posts the images back to a small local server. esbuild and sharp are installed by
 * vitest and Next.js. It takes a few minutes on a computer without a graphics card.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";

const folder = fileURLToPath(new URL("../apps/careroute/src/components/city/", import.meta.url));

/** Runs in the page: take every photograph in both sizes, by day and by night. */
const PAGE = `
import { City3D } from "./city-3d";
import { LANES, Projection, Route, TRAFFIC, TRAVEL } from "./city-map";
import { LARGE, PICTURE as P } from "./picture-format";

const route = new Route();
const still = { ...route.pose(0), travelled: 0, size: 0 };
const sheet = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
const send = async (name, canvas) =>
  fetch("/" + name, { method: "POST", body: await new Promise((done) => canvas.toBlob(done)) });

/** A scene at a scale of the standard picture, and the projection it uses. */
function open(scale, from, night) {
  const canvas = document.createElement("canvas");
  const city = new City3D(canvas, from, night);
  const projection = Object.assign(new Projection(P.width * scale, P.height * scale), { radius: P.radius * scale, top: P.top * scale });
  city.resize(projection);
  return { canvas, city, projection };
}

async function photograph(scale, suffix, night) {
  const { canvas, city, projection } = open(scale, undefined, night);
  /** Copy the cell around a street point to a place on a sheet. */
  const copy = (c, s, t, cell, column, row) => {
    const [x, y] = projection.point(s, t);
    c.drawImage(canvas, x - cell / 2, y - cell / 2, cell, cell, column * cell, row * cell, cell, cell);
  };
  city.show("city");
  city.render(still, 0);
  await send("city" + suffix, canvas);

  const side = P.cars.cell * scale;
  const cars = sheet(P.cars.frames * side, TRAFFIC.length * side);
  for (const [row, { lane, way }] of TRAFFIC.entries()) {
    city.show({ car: row });
    for (let frame = 0; frame < P.cars.frames; frame++) {
      const travel = (TRAVEL * frame) / (P.cars.frames - 1);
      city.render(still, travel);
      copy(cars.getContext("2d"), way * (travel - TRAVEL / 2), lane + way * 0.0075, side, frame, row);
    }
  }
  await send("city-cars" + suffix, cars);

  const cell = P.van.cell * scale;
  const van = sheet(P.van.columns * cell, Math.ceil(P.van.frames / P.van.columns) * cell);
  city.show("van");
  for (let frame = 0; frame < P.van.frames; frame++) {
    const travelled = (route.total * frame) / (P.van.frames - 1);
    const pose = route.pose(travelled);
    city.render({ ...pose, travelled, size: P.van.size }, 0);
    copy(van.getContext("2d"), pose.s, pose.t, cell, frame % P.van.columns, Math.floor(frame / P.van.columns));
  }
  await send("city-van" + suffix, van);
}

/** For each street with traffic, the outline of what stands in front of it. */
async function photographFronts() {
  const height = P.height * P.frontScale;
  const fronts = sheet(P.width * P.frontScale, height * LANES.length);
  const c = fronts.getContext("2d");
  for (const [index, lane] of LANES.entries()) {
    const { canvas, city } = open(P.frontScale, lane);
    city.show("shapes");
    city.render(still, 0);
    c.drawImage(canvas, 0, index * height);
  }
  c.globalCompositeOperation = "source-in";
  c.fillRect(0, 0, fronts.width, fronts.height);
  await send("city-front", fronts);
}

Promise.resolve()
  .then(photographFronts)
  .then(() => photograph(1, "", false))
  .then(() => photograph(LARGE, "-large", false))
  // The night city, for dark mode.
  .then(() => photograph(1, "-night", true))
  .then(() => photograph(LARGE, "-night-large", true))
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
  if (/^city[a-z-]*$/.test(name)) {
    const { size } = await sharp(Buffer.concat(chunks)).webp({ quality: name.endsWith("-large") ? 58 : 74, alphaQuality: 70, effort: 5 }).toFile(`${folder}${name}.webp`);
    console.log(`${name}.webp: ${Math.round(size / 1024)} KB`);
  }
  response.end();
  if (name === "done") finish("Done.", 0);
});
server.listen(0, "127.0.0.1", () => {
  const profile = mkdtempSync(join(tmpdir(), "render-city-"));
  browser = spawn(chrome, ["--headless=new", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
});
setTimeout(() => finish("Timed out.", 1), 900_000);
