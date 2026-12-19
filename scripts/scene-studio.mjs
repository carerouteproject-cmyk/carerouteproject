/**
 * Opens a 3D scene in headless Chrome (set CHROME_PATH if it is not found) and writes the
 * photographs its page takes next to the scene's code. Used by render-clinic.mjs and
 * render-rides.mjs. The page posts its images back to a small local server.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";

/** The browser helpers a page imports as "scene-sheet". */
const SHEET = fileURLToPath(new URL("./scene-sheet.js", import.meta.url));

/**
 * Run a page that photographs a scene, then exit.
 *
 * @param {{folder: string, page: string}} options - The scene's folder, where the images go,
 *   and the page's code: a module with a function all().
 */
export async function photograph({ folder, page }) {
  const bundle = await build({
    stdin: {
      contents: `${page}
all()
  .then(() => fetch("/done", { method: "POST" }))
  .catch((error) => fetch("/failed", { method: "POST", body: String(error.stack) }));`,
      resolveDir: folder,
      loader: "js",
    },
    alias: { "scene-sheet": SHEET },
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
    const body = Buffer.concat(chunks);
    const name = request.url.slice(1);
    if (name === "failed") finish(body.toString(), 1);
    else if (/^[a-z-]+\.json$/.test(name)) writeFileSync(join(folder, name), `${body}\n`);
    else if (/^[a-z]+-[a-z-]+$/.test(name)) {
      const quality = name.endsWith("-moving") ? 68 : 80;
      const { size } = await sharp(body).webp({ quality, alphaQuality: 85, effort: 5 }).toFile(join(folder, `${name}.webp`));
      console.log(`${name}.webp: ${Math.round(size / 1024)} KB`);
    }
    response.end();
    if (name === "done") finish("Done.", 0);
  });
  server.listen(0, "127.0.0.1", () => {
    const profile = mkdtempSync(join(tmpdir(), "render-scene-"));
    browser = spawn(chrome, ["--headless=new", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  });
  setTimeout(() => finish("Timed out.", 1), 300_000);
}
