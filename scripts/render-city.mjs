/**
 * Photograph CareRoute's 3D city for computers that cannot draw it: writes city.webp and
 * city-van.webp next to the scene's code. Run it after changing city-3d.ts or city-map.ts:
 *
 *   node scripts/render-city.mjs
 *
 * It opens the real scene in headless Chrome (set CHROME_PATH if it is not found). The
 * page posts the images back to a small local server. esbuild and sharp are installed by
 * vitest and Next.js.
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

/** Runs in the page: draw the city without the van, then the van at each step. */
const PAGE = `
import { City3D } from "./city-3d";
import { Projection, Route } from "./city-map";
import { PICTURE as P } from "./picture-format";

// Any machine may take the pictures, and the canvas must stay readable.
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (kind, options) {
  return getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: true });
};
const send = async (name, canvas) =>
  fetch("/" + name, { method: "POST", body: await new Promise((done) => canvas.toBlob(done)) });

async function main() {
  const canvas = document.createElement("canvas");
  const city = new City3D(canvas);
  const projection = Object.assign(new Projection(P.width, P.height), { radius: P.radius, top: P.top });
  city.resize(projection, 1);
  const route = new Route();
  city.render({ ...route.pose(0), travelled: 0, size: 0 }, 0);
  await send("city", canvas);

  city.isolateVan();
  const sheet = document.createElement("canvas");
  sheet.width = P.columns * P.cell;
  sheet.height = Math.ceil(P.frames / P.columns) * P.cell;
  const c = sheet.getContext("2d");
  for (let frame = 0; frame < P.frames; frame++) {
    const travelled = (route.total * frame) / (P.frames - 1);
    const pose = route.pose(travelled);
    city.render({ ...pose, travelled, size: P.vanSize }, 0);
    const [x, y] = projection.point(pose.s, pose.t);
    c.drawImage(canvas, x - P.cell / 2, y - P.cell / 2, P.cell, P.cell, (frame % P.columns) * P.cell, Math.floor(frame / P.columns) * P.cell, P.cell, P.cell);
  }
  await send("city-van", sheet);
  await fetch("/done", { method: "POST" });
}
main().catch((error) => fetch("/failed", { method: "POST", body: String(error.stack) }));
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
  if (name === "city" || name === "city-van") {
    const { size } = await sharp(Buffer.concat(chunks)).webp({ quality: 74, alphaQuality: 70, effort: 6 }).toFile(`${folder}${name}.webp`);
    console.log(`${name}.webp: ${Math.round(size / 1024)} KB`);
  }
  response.end();
  if (name === "done") finish("Done.", 0);
});
server.listen(0, "127.0.0.1", () => {
  const profile = mkdtempSync(join(tmpdir(), "render-city-"));
  browser = spawn(chrome, ["--headless=new", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
});
setTimeout(() => finish("Timed out.", 1), 100_000);
