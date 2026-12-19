/**
 * Photograph Riverbend Rides' 3D city: writes the hero's picture by day and by night with
 * everything that moves in it, the map, and the three vehicles, next to the scene's code.
 * The site shows only these images. Run it after changing anything in that folder's
 * city-3d.ts, city-ground.ts, city-moves.ts or workshop.ts:
 *
 *   node scripts/render-rides.mjs          everything
 *   node scripts/render-rides.mjs draft    only the still pictures, to look at a change
 */
import { fileURLToPath } from "node:url";
import { photograph } from "./scene-studio.mjs";

const draft = process.argv[2] === "draft";

/** Sizes in pixels: about twice what the page shows on a wide screen. */
const HERO = { width: 1800, height: 1060 };
const MAP_SIZE = { width: 1800, height: 1160 };
const CARD = { width: 960, height: 620 };
/** How many sides of each vehicle the map has, and the side of each picture. */
const TURNS = { count: 32, columns: 16, size: 200 };

await photograph({
  folder: fileURLToPath(new URL("../apps/transport/src/components/scene/", import.meta.url)),
  page: `
import { pack, send, sheet, take } from "scene-sheet";
import { MAP, openCity, openStudio, SHOT, VEHICLES } from "./city-3d";
import { PATHS, RAMP_FRAMES, SWAYING } from "./city-moves";

async function theme(night) {
  const canvas = document.createElement("canvas");
  const name = night ? "night" : "day";
  const city = openCity(canvas, night);
  const plan = city.map(${MAP_SIZE.width}, ${MAP_SIZE.height});
  await send("map-" + name, canvas);
  if (!night) await send("map-plan.json", JSON.stringify({ ...plan, turns: ${JSON.stringify(TURNS)} }));
  city.size(${HERO.width}, ${HERO.height});
  city.still();
  await send("city-" + name, canvas);
  city.empty();
  await send("city-" + name + "-empty", canvas);
  const shots = {};
  if (!${draft}) {
    for (const [key, { frames }] of Object.entries(PATHS)) shots[key] = take(canvas, SHOT, frames, (share) => city.mover(key, share));
    shots.ramp = take(canvas, SHOT, RAMP_FRAMES, (share) => city.ramp(share));
    SWAYING.forEach((key, index) => (shots[key] = take(canvas, SHOT, 1, () => city.tree(index))));
  }
  city.dispose();
  return shots;
}

async function vehicles() {
  const canvas = document.createElement("canvas");
  const studio = openStudio(canvas);
  for (const id of VEHICLES) {
    studio.card(id, ${CARD.width}, ${CARD.height});
    await send("ride-" + id, canvas);
  }
  const { size, count, columns } = ${JSON.stringify(TURNS)};
  const rows = count / columns;
  const all = sheet(size * columns, size * rows * VEHICLES.length);
  const c = all.getContext("2d");
  const reach = (size * MAP.reach) / ${MAP_SIZE.width};
  VEHICLES.forEach((id, row) => {
    for (const index of studio.turns(id, size, count, reach)) c.drawImage(canvas, (index % columns) * size, (row * rows + Math.floor(index / columns)) * size);
  });
  await send("map-vehicles", all);
  studio.dispose();
}

async function all() {
  await vehicles();
  const themes = { day: await theme(false), night: await theme(true) };
  if (!${draft}) await pack("city", themes, { size: SHOT, across: 3000, width: ${HERO.width}, height: ${HERO.height} });
}
`,
});
