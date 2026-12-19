/**
 * Photograph the clinic's 3D scenes: writes the building by day and by night, and each
 * doctor's portrait, next to the scenes' code. The site shows only these images. Run it
 * after changing clinic-3d.ts or doctors-3d.ts:
 *
 *   node scripts/render-clinic.mjs
 *
 * It opens the scene in headless Chrome (set CHROME_PATH if it is not found), like
 * scripts/render-city.mjs. The page posts the images back to a small local server.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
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

/** Width and height of a portrait, in pixels. */
const PORTRAIT = 400;

/** Runs in the page: draw the building by day and by night, then the doctors. */
const PAGE = `
import { drawClinic } from "./clinic-3d";
import { DOCTOR_LOOKS, drawDoctor } from "./doctors-3d";
async function photograph(name, draw) {
  const canvas = document.createElement("canvas");
  draw(canvas);
  await fetch("/" + name, { method: "POST", body: await new Promise((done) => canvas.toBlob(done)) });
}
async function all() {
  for (const night of [false, true]) await photograph(night ? "clinic-night" : "clinic-day", (canvas) => drawClinic(canvas, ${WIDTH}, ${HEIGHT}, night));
  for (const [id, look] of Object.entries(DOCTOR_LOOKS)) await photograph(id, (canvas) => drawDoctor(canvas, ${PORTRAIT}, look));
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
  if (/^(clinic|dr)-[a-z-]+$/.test(name)) {
    const { size } = await sharp(Buffer.concat(chunks)).webp({ quality: 80, alphaQuality: 85, effort: 5 }).toFile(`${folder}${name}.webp`);
    console.log(`${name}.webp: ${Math.round(size / 1024)} KB`);
  }
  response.end();
  if (name === "done") finish("Done.", 0);
});
server.listen(0, "127.0.0.1", () => {
  const profile = mkdtempSync(join(tmpdir(), "render-clinic-"));
  browser = spawn(chrome, ["--headless=new", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
});
setTimeout(() => finish("Timed out.", 1), 300_000);
