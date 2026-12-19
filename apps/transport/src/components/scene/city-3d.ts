/**
 * The 3D model of Riverbend for the rides page: six zones on an island, with a river, a
 * lake and two avenues; and the three vehicles on their own.
 *
 * The site never loads this file. scripts/render-rides.mjs photographs it by day and by
 * night: the hero's picture, everything that moves in it (city-moves.ts), the map and the
 * vehicles. The page plays the photographs (city-stage.ts), so every computer sees the same.
 */
import * as T from "three";
import { AVENUES, EDGE, ROAD_HALF, STREETS } from "./city-ground";
import { momentAt, PATHS, STILL_AT, STOP_POSE, type Pose } from "./city-moves";
import { light, openWorkshop, type Workshop } from "./workshop";

/** Side of the square a moving thing is photographed in, in pixels. */
export const SHOT = 420;

/** Where a photograph goes: its middle, in the picture's pixels. */
export interface Shot {
  x: number;
  y: number;
}

/** The map's camera looks from this high, turned a little to the side; and half the meters it shows across. */
export const MAP = { rise: 0.9, turn: 0.2, reach: 36 };
const mapDirection = () =>
  new T.Vector3(Math.sin(MAP.turn) * Math.cos(MAP.rise), Math.sin(MAP.rise), Math.cos(MAP.turn) * Math.cos(MAP.rise));

/** Build the ground, the roads, the water and the six zones. Returns the trees that sway. */
function buildCity(shop: Workshop): T.Group[] {
  const { M, box, post, ball, add, slab, lying, tree, bush, house, random, outline } = shop;
  const [width, depth] = [EDGE.right - EDGE.left, EDGE.front - EDGE.back];
  const middle = (EDGE.front + EDGE.back) / 2;
  slab(M.curb, 0, -1.3, middle, width + 1, depth + 1, 0.9, 5);
  slab(M.grass, 0, -0.4, middle, width, depth, 0.4, 4.6);

  // ---- The river comes from the left, bends around Lakeshore and runs into the lake ----
  const river = (grow: number) => {
    const shape = new T.Shape();
    // Drawn from above: y points away from the viewer.
    shape.moveTo(-32, -4 + grow).lineTo(-18, -4 + grow).quadraticCurveTo(-14.6 + grow, -4 + grow, -14.6 + grow, -7.4);
    shape.lineTo(-14.6 + grow, -21).quadraticCurveTo(-14.4 + grow, -25, -18, -25).lineTo(-27.4, -25).quadraticCurveTo(-32, -25, -32, -20.4);
    shape.lineTo(-32, -20.2 + grow).lineTo(-19 - grow, -20.2 + grow).quadraticCurveTo(-17.6 - grow, -20.2 + grow, -17.6 - grow, -18.6);
    shape.lineTo(-17.6 - grow, -8.2).quadraticCurveTo(-17.6 - grow, -6.9 - grow, -19, -6.9 - grow).lineTo(-32, -6.9 - grow);
    return shape;
  };
  lying(M.sand, river(0.45), 0.005, 0.02);
  lying(M.water, river(0), 0.015, 0.03);
  for (const [x, z, w] of [[-27, 5.2, 2], [-21.5, 5.7, 1.4], [-16.1, 11, 0.7], [-27, 24, 2.2], [-18, 23.9, 1.8], [-23, 21.2, 1.6]] as const) box(M.foam, x, 0.045, z, w, 0.01, 0.09);

  // ---- Roads, with pavements, lane marks and crossings ----
  const long = AVENUES.front - EDGE.back;
  for (const x of STREETS) {
    box(M.path, x, -0.33, EDGE.back + long / 2, ROAD_HALF * 2 + 2, 0.38, long);
    box(M.road, x, -0.315, EDGE.back + long / 2, ROAD_HALF * 2, 0.39, long);
  }
  for (const z of [AVENUES.back, AVENUES.front]) {
    for (const [from, to] of [[-32, -13.8], [-8.2, 8.2], [13.8, 32]] as const) box(M.path, (from + to) / 2, -0.325, z, to - from, 0.38, ROAD_HALF * 2 + 2);
    box(M.road, 0, -0.32, z, width, 0.39, ROAD_HALF * 2);
  }
  const nearStreet = (x: number, room: number) => STREETS.some((street) => Math.abs(x - street) < room);
  for (const z of [AVENUES.back, AVENUES.front]) for (let x = -30.5; x <= 30.5; x += 2.5) if (!nearStreet(x, 5)) box(M.white, x, 0.075, z, 1.2, 0.01, 0.14);
  for (const x of STREETS) for (let z = -15; z < 13; z += 2.5) if (Math.abs(z) > 4.6) box(M.white, x, 0.08, z, 0.14, 0.01, 1.2);
  for (const street of STREETS)
    for (const [x, z] of [[street - 3.9, 0], [street + 3.9, 0], [street - 3.9, 17], [street + 3.9, 17]] as const)
      for (let i = -2; i <= 2; i += 1) box(M.white, x, 0.075, z + i, 1.5, 0.012, 0.5);
  // The bridge to Lakeshore.
  for (const z of [AVENUES.front - ROAD_HALF - 0.9, AVENUES.front + ROAD_HALF + 0.9]) {
    box(M.white, -16.1, 0.05, z, 4.6, 0.75, 0.18);
    for (const x of [-18.3, -13.9]) box(M.roofs[0]!, x, 0.05, z, 0.35, 1.1, 0.35);
  }
  // The wide pavement where the van stops, with a tactile strip at the kerb.
  box(M.path, 7, -0.33, 22.1, 25, 0.385, 4);
  for (let x = -4.6; x < 19; x += 0.62) box(M.yellow, x, 0.04, 20.25, 0.48, 0.03, 0.5);

  // ---- Hillcrest: houses on a green hill ----
  for (const [x, z, r, y, paint] of [[-22.5, -9, 7.5, -0.3, M.lawn], [-23.2, -10, 5.4, 0.9, M.grass], [-24, -11, 3.3, 2.1, M.lawn]] as const)
    add(new T.CylinderGeometry(r, r + 0.9, 1.3, 48), paint, x, y + 0.65, z).scale.z = 0.72;
  house({ x: -24, z: -11, w: 3.4, d: 2.8, h: 2.6, wall: M.cream, roof: M.roofs[0], seed: 0.5 }, 3.4);
  house({ x: -19.6, z: -9, w: 2.6, d: 2.2, h: 2.1, wall: M.rose, roof: M.roofs[2], seed: 0.2 }, 2.2);
  house({ x: -27.6, z: -7.8, w: 2.6, d: 2.2, h: 2.1, wall: M.butter, roof: M.roofs[1], seed: 0.7 }, 1);
  for (const [x, z, s, y] of [[-20.5, -12.6, 1.2, 2], [-27.6, -11.6, 1.2, 1], [-30.4, -6, 1, 0], [-15.6, -6, 1.1, 0], [-22.6, -5.7, 0.8, 1], [-16, -12.6, 1.3, 0], [-30.4, -12.2, 1.3, 0]] as const)
    tree(x, z, s, random(x, z), y);

  // ---- Northside: blocks of flats around a small square ----
  house({ x: -4.8, z: -10.4, w: 4.4, d: 5, h: 8.4, wall: M.clay, seed: 0.6 });
  house({ x: 0.4, z: -11.6, w: 4.6, d: 4, h: 6.4, wall: M.cream, seed: 0.35 });
  house({ x: 5.2, z: -9.8, w: 3.8, d: 5.6, h: 10.4, wall: M.mist, seed: 0.8 });
  slab(M.path, 0.2, -0.3, -6.2, 5, 4, 0.36, 0.8);
  tree(0.2, -6.2, 1.1, 0.95);
  for (const x of [-2.9, 3.3]) bush(x, -4.8, 0.7);

  // ---- Eastgate: the old gate and the market ----
  for (const x of [17.6, 22.4]) {
    box(M.sand, x, 0, -6.4, 1.9, 5, 1.9);
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) box(M.sand, x + dx, 5, -6.4 + dz, 0.5, 0.5, 0.5);
    box(M.lit, x, 2.9, -5.42, 0.5, 1, 0.08);
  }
  const arch = new T.Shape();
  arch.moveTo(-1.5, 0).lineTo(-1.5, 4.2).lineTo(1.5, 4.2).lineTo(1.5, 0).lineTo(1.2, 0).lineTo(1.2, 1.9).absarc(0, 1.9, 1.2, 0, Math.PI, false).lineTo(-1.2, 0);
  add(new T.ExtrudeGeometry(arch, { depth: 1.3, bevelEnabled: false }), M.sand, 20, 0, -7.05);
  house({ x: 27.4, z: -10, w: 4.6, d: 4.4, h: 4.6, wall: M.rose, roof: M.roofs[1], seed: 0.45 });
  house({ x: 17.8, z: -12, w: 4.2, d: 3.4, h: 3.6, wall: M.butter, roof: M.roofs[3], seed: 0.15 });
  house({ x: 22.8, z: -12.2, w: 3.8, d: 3.4, h: 5.2, wall: M.cream, roof: M.roofs[0], seed: 0.9 });
  [M.orange, M.teal, M.yellow].forEach((paint, index) => {
    const x = 25.4 + index * 2.1;
    box(M.white, x, 0, -5, 1.6, 0.9, 1);
    for (const dx of [-0.7, 0.7]) box(M.wood, x + dx, 0, -4.6, 0.08, 1.9, 0.08);
    box(paint, x, 1.85, -4.9, 1.9, 0.12, 1.6).rotation.x = 0.28;
  });

  // ---- Lakeshore: beach houses, a lighthouse and a pier ----
  ([[-29, 11, M.butter, 3], [-25.4, 10.4, M.white, 0], [-21.8, 11, M.rose, 1]] as const).forEach(([x, z, wall, roof], index) =>
    house({ x, z, w: 2.8, d: 3, h: 2.5, wall, roof: M.roofs[roof], seed: 0.3 + index * 0.17 }),
  );
  tree(-30.4, 8.2, 0.9, 0.2);
  tree(-27.2, 8.6, 0.9, 0.6);
  tree(-19.2, 8.8, 0.9, 0.4);
  box(M.wood, -20.4, 0.12, 22.4, 1.2, 0.12, 4);
  for (const z of [21.6, 24]) for (const x of [-20.9, -19.9]) post(M.wood, x, -0.2, z, 0.09, 0.8);
  post(M.sand, -30, 0, 22, 1.5, 0.12);
  post(M.white, -30, 0, 22, 0.95, 4.4, undefined, 0.62);
  post(M.red, -30, 1.2, 22, 0.89, 1, undefined, 0.82);
  post(M.red, -30, 3.1, 22, 0.75, 0.9, undefined, 0.67);
  post(M.slate, -30, 4.4, 22, 0.85, 0.14);
  post(M.amber, -30, 4.5, 22, 0.45, 0.7);
  add(new T.ConeGeometry(0.72, 0.7, 24), M.red, -30, 5.55, 22);

  // ---- Old Town: small houses around the clock tower ----
  ([[-5.4, 10.6, 3.2, 3, M.butter, 0], [-5.2, 6.4, 3.4, 2.8, M.cream, 2], [5.6, 10.6, 3.2, 3.4, M.rose, 1], [5.4, 6.4, 3.4, 3, M.cream, 0], [0.1, 6, 3.4, 3.6, M.clay, 3]] as const).forEach(
    ([x, z, w, h, wall, roof], index) => house({ x, z, w, d: 3, h, wall, roof: M.roofs[roof], seed: 0.15 + index * 0.21 }),
  );
  slab(M.path, 0.1, -0.3, 10.6, 6.6, 5, 0.36, 1);
  box(M.cream, 0.1, 0, 9.8, 2.1, 6.4, 2.1);
  box(M.white, 0.1, 6.4, 9.8, 2.5, 0.3, 2.5);
  box(M.cream, 0.1, 6.7, 9.8, 1.9, 1.9, 1.9);
  add(new T.ConeGeometry(1.75, 2.2, 4), M.roofs[0]!, 0.1, 9.7, 9.8).rotation.y = Math.PI / 4;
  for (const side of [false, true]) {
    const hands = new T.Group();
    hands.position.set(side ? 1.07 : 0.1, 7.65, side ? 9.8 : 10.77);
    hands.rotation.y = side ? Math.PI / 2 : 0;
    shop.scene.add(hands);
    add(new T.CylinderGeometry(0.72, 0.72, 0.1, 32), shop.night ? M.lit : M.white, 0, 0, 0, hands).rotation.x = Math.PI / 2;
    box(M.dark, 0, -0.04, 0.07, 0.09, 0.56, 0.04, hands);
    box(M.dark, 0.18, -0.04, 0.07, 0.4, 0.09, 0.04, hands);
  }
  box(M.roofs[2]!, 0.1, 0, 10.86, 0.95, 1.7, 0.08);

  // ---- Downtown: glass towers and the clinic. The tall ones stand in front, so the back avenue stays in sight ----
  house({ x: 17.2, z: 10.4, w: 4, d: 3.8, h: 7.6, wall: M.mist, glass: true, seed: 0.42 });
  house({ x: 22, z: 10, w: 3.8, d: 3.8, h: 9.2, wall: M.white, glass: true, seed: 0.77 });
  house({ x: 18.4, z: 5.9, w: 4.2, d: 2.6, h: 3, wall: M.clay, seed: 0.25 });
  house({ x: 27.8, z: 6, w: 4, d: 3, h: 4.6, wall: M.navy, glass: true, seed: 0.2 });
  house({ x: 27.6, z: 11, w: 5.6, d: 2.8, h: 3.4, wall: M.white, seed: 0.62 });
  box(M.teal, 26, 2.1, 12.5, 1.2, 0.4, 0.12);
  box(M.teal, 26, 1.7, 12.5, 0.4, 1.2, 0.12);

  // ---- The front park, lamps and people ----
  for (const [x, z, s] of [[-7.6, 22.9, 1.2], [-11.6, 23, 1], [28.8, 23, 1.2], [8, -14.4, 0.8]] as const) tree(x, z, s, random(x, z));
  for (const x of [-9.6, 21.6, 25.8]) bush(x, 23.6, 0.7);
  box(M.wood, 14.4, 0.45, 23.4, 2.2, 0.12, 0.7);
  box(M.wood, 14.4, 0.7, 23.75, 2.2, 0.45, 0.1);
  for (const dx of [-0.9, 0.9]) box(M.slate, 14.4 + dx, 0, 23.4, 0.12, 0.45, 0.6);
  const lamps = [[-6.4, 20.9], [15.6, 20.9], [-7, 3.5], [7, 3.5], [26, 3.5], [-26, 13.5]] as const;
  for (const [x, z] of lamps) {
    post(M.slate, x, 0, z, 0.07, 3.2);
    ball(M.amber, x, 3.35, z, 0.24);
  }
  if (shop.night)
    for (const [x, z] of [...lamps, [-29, 22.6], [4.4, 22.6]] as const) {
      const lamp = new T.PointLight(0xffcf95, 34, 16);
      lamp.position.set(x, 3.1, z);
      shop.scene.add(lamp);
    }
  shop.person(11.6, 22.2, M.teal, M.skin[1]!, M.dark, 1.9);
  shop.person(12.6, 22.4, M.yellow, M.skin[2]!, M.stone, -1.3);
  shop.person(-3.4, 12.4, M.red, M.skin[0]!, M.dark, 0.7);

  // These sway, the farthest first. Nothing passes behind them.
  return [tree(-2.6, 12, 0.8, 0.5), tree(2.9, 12, 0.8, 0.1), tree(18.4, 23.2, 1.1, 0.4), tree(24, 23, 1.15, 0.7), tree(-3, 23.4, 1.1, 0.2)];
}

/**
 * Build the city, ready to photograph.
 *
 * @param canvas - The canvas to draw on. The background stays transparent.
 * @param night - Moonlight and lit windows, for the page's dark mode.
 */
export function openCity(canvas: HTMLCanvasElement, night: boolean) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const shop = openWorkshop(night);
  const { scene, M, box, outline, add } = shop;
  light(scene, night, 46);
  const trees = buildCity(shop);
  let [width, height] = [1, 1];
  const camera = new T.PerspectiveCamera(19.8, 1, 1, 400);
  camera.position.set(36, 63, 112);
  camera.lookAt(-0.6, 0.4, 4.6);

  // ---- What moves ----
  const van = shop.van();
  const walker = shop.person(0, 0, M.orange, M.skin[0]!, M.wood);
  const boat = new T.Group();
  scene.add(boat);
  const hull = outline([[-1.2, 0.5], [1.5, 0.5], [0.9, 0], [-0.9, 0]]);
  add(new T.ExtrudeGeometry(hull, { depth: 0.7, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.1, bevelSegments: 3 }), M.orange, 0, 0.02, -0.35, boat);
  box(M.wood, 0.1, 0.5, 0, 0.09, 3.1, 0.09, boat);
  add(new T.ExtrudeGeometry(outline([[0, 0], [1.35, 0], [0, 2.5]]), { depth: 0.04, bevelEnabled: false }), M.white, 0.2, 0.9, 0, boat);
  add(new T.ExtrudeGeometry(outline([[0, 0], [-0.95, 0], [0, 2.1]]), { depth: 0.04, bevelEnabled: false }), M.cream, 0, 0.9, 0, boat);
  const movers = {
    van: van.group,
    blue: shop.car(M.blue),
    yellow: shop.car(M.yellow, true),
    walker: walker.group,
    visitor: shop.wheelchair(M.teal, M.skin[2]!, M.stone),
    boat,
  };
  const moving: T.Object3D[] = [...Object.values(movers), ...trees];
  /** The shadow of a moving thing, on the ground. */
  const ground = new T.Mesh(new T.PlaneGeometry(64, 41), new T.ShadowMaterial({ opacity: night ? 0.28 : 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0.09, 4.5);
  ground.receiveShadow = true;
  ground.visible = false;
  scene.add(ground);

  const place = (group: T.Object3D, { x, y, z, turn }: Pose) => {
    group.position.set(x, y, z);
    group.rotation.y = turn;
  };
  /** Put something at a share of its path. */
  function follow(name: keyof typeof PATHS, share: number): void {
    const pose = PATHS[name].pose(share);
    place(movers[name], pose);
    if (name === "visitor") {
      // Lean back on the ramp, around the chair's own axis.
      movers.visitor.rotation.order = "YXZ";
      movers.visitor.rotation.x = pose.y > 0.06 && pose.y < 0.66 ? -0.22 : 0;
    }
    if (name !== "walker") return;
    const swing = Math.sin(share * 38 * 2.3) * 0.5;
    walker.legs.forEach((leg, side) => (leg.rotation.x = side ? swing : -swing));
    walker.arms.forEach((arm, side) => (arm.rotation.x = side ? -swing * 0.8 : swing * 0.8));
  }

  const meshes: T.Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof T.Mesh && object !== ground) meshes.push(object);
  });
  const looks = new Map(meshes.map((mesh) => [mesh, { material: mesh.material, castShadow: mesh.castShadow }]));
  /** Leaves no color, but still hides what is behind it. */
  const hider = new T.MeshBasicMaterial({ colorWrite: false });
  /** Leaves no color and hides nothing: only its shadow stays. */
  const ghost = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const within = (mesh: T.Object3D, group: T.Object3D) => {
    for (let at: T.Object3D | null = mesh; at; at = at.parent) if (at === group) return true;
    return false;
  };

  /** Photograph one thing alone with its shadow, cut by what stands in front of it. */
  function alone(group: T.Object3D, at: T.Vector3): Shot {
    for (const mesh of meshes) {
      const own = within(mesh, group);
      const look = looks.get(mesh)!;
      mesh.visible = own || !moving.some((other) => within(mesh, other));
      mesh.material = own ? look.material : hider;
      mesh.renderOrder = own ? 0 : -1;
      mesh.castShadow = own && look.castShadow;
    }
    ground.visible = !trees.includes(group as T.Group);
    camera.clearViewOffset();
    camera.updateMatrixWorld();
    const point = at.clone().project(camera);
    const x = Math.round(((point.x + 1) / 2) * width);
    const y = Math.round(((1 - point.y) / 2) * height);
    renderer.setSize(SHOT, SHOT, false);
    camera.setViewOffset(width, height, x - SHOT / 2, y - SHOT / 2, SHOT, SHOT);
    renderer.render(scene, camera);
    return { x, y };
  }

  return {
    /** Set the size of the hero's picture. */
    size(w: number, h: number): void {
      [width, height] = [w, h];
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    },
    /** The whole picture at the moment the animation starts. */
    still(): void {
      const now = momentAt(STILL_AT);
      for (const name of Object.keys(PATHS) as Array<keyof typeof PATHS>) {
        follow(name, now[name].share);
        movers[name].visible = now[name].alpha > 0;
      }
      van.open(now.ramp ?? 0);
      renderer.render(scene, camera);
      for (const group of moving) group.visible = true;
    },
    /** The picture without what moves. The trees leave their shadow. */
    empty(): void {
      for (const group of moving) group.visible = trees.includes(group as T.Group);
      const leaves = trees.flatMap((group) => meshes.filter((mesh) => within(mesh, group)));
      for (const mesh of leaves) mesh.material = ghost;
      renderer.render(scene, camera);
      for (const mesh of leaves) mesh.material = looks.get(mesh)!.material;
      for (const group of moving) group.visible = true;
    },
    /** The city from higher up, flat like a map, without traffic. Returns where the ground falls in it. */
    map(w: number, h: number) {
      for (const group of Object.values(movers)) group.visible = group === boat;
      follow("boat", 0.45);
      const tall = (MAP.reach * h) / w;
      const from = new T.OrthographicCamera(-MAP.reach, MAP.reach, tall, -tall, 1, 300);
      const target = new T.Vector3(0, 1, 4);
      from.position.copy(mapDirection()).multiplyScalar(120).add(target);
      from.lookAt(target);
      from.updateMatrixWorld();
      renderer.setSize(w, h, false);
      renderer.render(scene, from);
      const at = (x: number, y: number, z: number) => {
        const point = new T.Vector3(x, y, z).project(from);
        return [((point.x + 1) / 2) * w, ((1 - point.y) / 2) * h] as const;
      };
      const origin = at(0, 0, 0);
      const step = (to: readonly [number, number]) => [0, 1].map((axis) => Number((to[axis]! - origin[axis]!).toFixed(4)));
      for (const group of moving) group.visible = true;
      return { width: w, height: h, origin, x: step(at(1, 0, 0)), y: step(at(0, 1, 0)), z: step(at(0, 0, 1)) };
    },
    /** Something at a share of its path. */
    mover(name: keyof typeof PATHS, share: number): Shot {
      follow(name, share);
      van.open(0);
      return alone(movers[name], movers[name].position.clone().setY(1));
    },
    /** The waiting van, from closed to the ramp on the pavement. */
    ramp(share: number): Shot {
      place(van.group, STOP_POSE);
      van.open(share);
      return alone(van.group, van.group.position.clone().setY(1));
    },
    /** A swaying tree, around the foot of its trunk. */
    tree(index: number): Shot {
      return alone(trees[index]!, trees[index]!.position.clone());
    },
    dispose: () => renderer.dispose(),
  };
}

/** The vehicles of the three kinds of ride, by their id. */
export const VEHICLES = ["standard", "accessible-van", "assisted-care"] as const;
type Vehicle = (typeof VEHICLES)[number];

/**
 * Open the studio for the vehicles: each with its passengers for its card, and each alone
 * from every side for the map.
 *
 * @param canvas - The canvas to draw on.
 */
export function openStudio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  function open(id: Vehicle, reach: number) {
    const shop = openWorkshop(false);
    light(shop.scene, false, reach);
    const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    shop.scene.add(floor);
    const van = id === "accessible-van" ? shop.van() : null;
    const group = van ? van.group : id === "standard" ? shop.car(shop.M.orange) : shop.careCar(shop.M.teal);
    return { shop, van, group };
  }

  return {
    /** A vehicle ready to pick someone up, for its card. */
    card(id: Vehicle, width: number, height: number): void {
      const { shop, van } = open(id, 9);
      const { M, box, post } = shop;
      const camera = new T.PerspectiveCamera(20, width / height, 1, 100);
      const [x, y, z, far] = { standard: [0, 0.85, 0.6, 0.66], "accessible-van": [0, 1.25, 1.1, 0.86], "assisted-care": [0, 1, 0.8, 0.72] }[id] as [number, number, number, number];
      camera.position.set(9.5 * far + x, 6.4 * far + y, 19 * far + z);
      camera.lookAt(x, y, z);
      if (id === "standard") {
        const guest = shop.person(0.2, 1.9, M.yellow, M.skin[0]!, M.dark, 2.6);
        guest.arms[1]!.rotation.set(-2.3, 0, 0);
        box(M.roofs[2]!, 0.95, 0, 2, 0.42, 0.62, 0.26);
        box(M.metal, 0.95, 0.62, 2, 0.2, 0.2, 0.05);
      }
      if (van) {
        van.open(1);
        const guest = shop.wheelchair(M.yellow, M.skin[1]!, M.dark);
        guest.rotation.order = "YXZ";
        guest.position.set(-0.2, 0.16, 3);
        guest.rotation.set(-0.2, Math.PI - 0.1, 0);
        const driver = shop.person(1.8, 2.5, M.orange, M.skin[2]!, M.wood, -1.3);
        driver.arms[0]!.rotation.x = -0.9;
      }
      if (id === "assisted-care") {
        const guest = shop.person(-0.55, 1.95, M.blue, M.skin[2]!, M.white, 0.25);
        guest.arms[0]!.rotation.x = -0.6;
        guest.arms[1]!.rotation.x = -0.5;
        post(M.wood, -0.95, 0.02, 2.4, 0.035, 0.98);
        const helper = shop.person(0.2, 1.9, M.orange, M.skin[0]!, M.dark, 0.1);
        helper.arms[0]!.rotation.x = -0.7;
      }
      renderer.setSize(width, height, false);
      renderer.render(shop.scene, camera);
    },
    /**
     * A vehicle alone, seen like on the map, turned to each side in order.
     *
     * @param reach - Half the meters each picture shows across.
     */
    *turns(id: Vehicle, size: number, count: number, reach: number) {
      const { shop, group } = open(id, 8);
      const camera = new T.OrthographicCamera(-reach, reach, reach, -reach, 1, 300);
      camera.position.copy(mapDirection()).multiplyScalar(60);
      camera.lookAt(0, 0, 0);
      renderer.setSize(size, size, false);
      for (let index = 0; index < count; index += 1) {
        group.rotation.y = (index / count) * Math.PI * 2;
        renderer.render(shop.scene, camera);
        yield index;
      }
    },
    dispose: () => renderer.dispose(),
  };
}

