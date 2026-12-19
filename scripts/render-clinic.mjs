/**
 * Photograph the clinic's 3D scene: writes the building by day and by night, and everything
 * that moves in it, next to the scene's code. The site shows only these images. Run it after
 * changing clinic-3d.ts or clinic-moves.ts:
 *
 *   node scripts/render-clinic.mjs
 */
import { fileURLToPath } from "node:url";
import { photograph } from "./scene-studio.mjs";

/** Size of the pictures, in pixels: twice what the page shows on a wide screen. */
const WIDTH = 1800;
const HEIGHT = 1240;

await photograph({
  folder: fileURLToPath(new URL("../apps/clinic/src/components/scene/", import.meta.url)),
  page: `
import { pack, send, take } from "scene-sheet";
import { openClinic, SHOT } from "./clinic-3d";
import { PATHS, SWAYING } from "./clinic-moves";

/** Photograph everything. Returns each moving thing's photographs. */
async function theme(night) {
  const canvas = document.createElement("canvas");
  const name = "clinic-" + (night ? "night" : "day");
  const clinic = openClinic(canvas, ${WIDTH}, ${HEIGHT}, night);
  clinic.still();
  await send(name, canvas);
  clinic.empty();
  await send(name + "-empty", canvas);
  const shots = {};
  for (const [key, { frames }] of Object.entries(PATHS)) shots[key] = take(canvas, SHOT, frames, (share) => clinic.mover(key, share));
  shots.doors = take(canvas, SHOT, 12, (share) => clinic.doors(share));
  shots.lift = take(canvas, SHOT, 12, (share) => clinic.lift(share, false));
  shots.riding = take(canvas, SHOT, 12, (share) => clinic.lift(share, true));
  SWAYING.forEach((key, index) => (shots[key] = take(canvas, SHOT, 1, () => clinic.tree(index))));
  if (!night) {
    clinic.glass();
    await send("clinic-glass", canvas);
  }
  clinic.dispose();
  return shots;
}

async function all() {
  await pack("clinic", { day: await theme(false), night: await theme(true) }, { size: SHOT, across: 3000, width: ${WIDTH}, height: ${HEIGHT} });
}
`,
});
