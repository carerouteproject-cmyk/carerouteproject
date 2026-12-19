/**
 * The 3D model of the hero's city: buildings, trees, traffic and the accessible van.
 *
 * The site never loads this file. scripts/render-city.mjs photographs the scene, and
 * city-picture.ts shows the photographs, so every computer sees the same city.
 *
 * Everything is built from simple shapes in code; there are no models or image files.
 * The picture is transparent and lies over the ground and route that city-stage.ts draws.
 * The orthographic camera matches Projection in city-map.ts exactly, so both line up.
 */
import * as T from "three";
import { BLOCK_S, BLOCK_T, isPark, isQuiet, random, river, STOPS, TILT, TRAFFIC, type Projection } from "./city-map";

/** Where the van is, which way it points, how far it has driven and how large it is. */
export interface VanState {
  s: number;
  t: number;
  headingS: number;
  headingT: number;
  travelled: number;
  size: number;
}

/** Points of a side view, in vehicle lengths. */
type Outline = ReadonlyArray<readonly [x: number, y: number]>;

/** A vehicle one unit long, driving towards +x. */
interface VehicleShape {
  body: T.Material;
  trim: T.Material;
  profile: Outline;
  windows: Outline[];
  width: number;
  wheels: number[];
  /** The windshield's lower and upper points. */
  screen: readonly [readonly [number, number], readonly [number, number]];
  nose: number;
  tail: number;
}

/** A vehicle in the scene, and the wheels to turn. */
interface Vehicle {
  group: T.Group;
  wheels: T.Object3D[];
}

/** Pick an item with a number from 0 to 1. */
function pick<Item>(items: readonly Item[], share: number): Item {
  return items[Math.min(items.length - 1, Math.floor(share * items.length))]!;
}

/** What a photograph shows: the city alone, the van alone, one car, or only solid shapes. */
export type Subject = "city" | "van" | "shapes" | { car: number };

/** The city on one canvas. */
export class City3D {
  /** Match a projection. */
  readonly resize: (projection: Projection) => void;
  /** Choose what the next photographs show. "van" is final: it turns the city invisible. */
  readonly show: (subject: Subject) => void;
  /** Draw a frame: the van, and every car at one distance across the city. */
  readonly render: (van: VanState, travel: number) => void;

  /**
   * @param canvas - The canvas to draw on.
   * @param from - Leave out the blocks behind this street (a `t` coordinate).
   * @param night - Moonlight, lit windows and headlights, for the page's dark mode.
   */
  constructor(canvas: HTMLCanvasElement, from = -Infinity, night = false) {
    const { resize, show, render } = buildCity(canvas, from, night);
    this.resize = resize;
    this.show = show;
    this.render = render;
  }
}

/** Build the whole scene and return its controls. */
function buildCity(canvas: HTMLCanvasElement, from: number, night: boolean): Pick<City3D, "resize" | "show" | "render"> {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    // The photographs are read after drawing.
    preserveDrawingBuffer: true,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();

  // Camera and light.
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.set(0, Math.sin(TILT) * 4, Math.cos(TILT) * 4);
  camera.up.set(0, Math.cos(TILT), -Math.sin(TILT));
  camera.lookAt(0, 0, 0);
  scene.add(night ? new T.HemisphereLight(0xa9c8d8, 0x2c443c, 0.85) : new T.HemisphereLight(0xffffff, 0xd3dfd8, 2.15));
  const sun = night ? new T.DirectionalLight(0xbcd3ff, 0.75) : new T.DirectionalLight(0xfff6e8, 2.1);
  sun.position.set(-1.7, 2.6, 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -0.9, near: 0.5, far: 6 });
  sun.shadow.normalBias = 0.0012;
  scene.add(sun);
  const ground = new T.Mesh(new T.SphereGeometry(0.9998, 180, 120), new T.ShadowMaterial(night ? { color: 0x000000, opacity: 0.35 } : { color: 0x12362c, opacity: 0.2 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- Materials ----
  const flat = (color: number) => new T.MeshLambertMaterial({ color });
  /** A surface that shines at night. */
  const shining = (color: number, light: number, strength = 1) =>
    new T.MeshLambertMaterial(night ? { color, emissive: light, emissiveIntensity: strength } : { color });
  const BAY = 0.0105;
  const FLOOR = 0.0115;
  /** A wall of 4 by 4 windows that repeats, with a few lit ones. */
  function facade(wall: string, kind: "plain" | "balcony" | "ribbon") {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    g.fillStyle = wall;
    g.fillRect(0, 0, 512, 512);
    // What shines at night: only the lit windows.
    const glow = document.createElement("canvas");
    glow.width = glow.height = 512;
    const shine = glow.getContext("2d")!;
    shine.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const X = x * 128;
        const Y = y * 128;
        const wide = kind === "ribbon";
        const [l, w, top, h] = wide ? ([4, 120, 34, 62] as const) : ([32, 64, 24, 76] as const);
        g.fillStyle = "#ffffff";
        g.fillRect(X + l - 6, Y + top - 6, w + 12, h + 12);
        const glass = g.createLinearGradient(X, Y + top, X + w, Y + top + h);
        const lit = random(x * 3 + wall.length, y * 5 + 2) > (night ? 0.58 : 0.8);
        glass.addColorStop(0, lit ? "#ffe9bd" : "#a8c6c4");
        glass.addColorStop(1, lit ? "#f3cf8d" : "#4f7477");
        g.fillStyle = glass;
        g.fillRect(X + l, Y + top, w, h);
        if (lit) {
          shine.fillStyle = glass;
          shine.fillRect(X + l, Y + top, w, h);
        }
        g.fillStyle = "#ffffff";
        g.fillRect(X + l + w / 2 - 3, Y + top, 6, h);
        g.fillStyle = "rgba(20,45,38,.28)";
        g.fillRect(X + l - 8, Y + top + h + 6, w + 16, 6);
        if (kind === "balcony" && x % 2 === 0) {
          g.fillStyle = "#42605a";
          g.fillRect(X + 14, Y + 78, 100, 5);
          for (let b = 0; b < 9; b++) g.fillRect(X + 16 + b * 12, Y + 80, 3, 30);
          g.fillRect(X + 10, Y + 108, 108, 8);
        }
      }
    const texture = (image: HTMLCanvasElement) => {
      const map = new T.CanvasTexture(image);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    };
    const map = texture(c);
    return new T.MeshLambertMaterial(night ? { map, emissive: 0xffffff, emissiveMap: texture(glow), emissiveIntensity: 0.95 } : { map });
  }
  const PLAIN = facade("#f6f5f1", "plain");
  const RIBBON = facade("#f2f4f2", "ribbon");
  const M = {
    walls: [PLAIN, facade("#eadfce", "balcony"), facade("#d9e4dd", "plain"), facade("#e3cdbd", "balcony"), RIBBON], ribbon: RIBBON, brick: PLAIN,
    white: flat(0xffffff), cream: flat(0xf1eadf), sand: flat(0xe6d6c4), sage: flat(0xd5e2da), stone: flat(0xcfd6d1),
    roof: flat(0xb9c3bd), slate: flat(0x64736e), clay: flat(0xb9816a), glass: flat(0x5d8587), dark: flat(0x22312d),
    green: flat(0x0f4c3f), leafGreen: flat(0x2c8a6c), mint: flat(0xbfe8d4), wood: flat(0x8a6a50),
    hedge: flat(0x478a6b), leaf: [flat(0x5fa07f), flat(0x7db795), flat(0x478a6b)], amber: shining(0xffc56b, 0xffc56b), red: shining(0xd4493f, 0xd4493f),
    // The van, which must stand out, windows of homes and shops, lit signs, and the office floors where someone still works.
    van: shining(0xffffff, 0xeafff6, 0.42), pane: shining(0x5d8587, 0xe8b66a, 0.9), sign: shining(0xffffff, 0xdffff0, 0.9), late: shining(0x5d8587, 0xd9b070, 0.75),
  };

  // ---- Merging: every static piece ends up in one mesh per material ----
  const bags = new Map<T.Material, T.BufferGeometry[]>();
  const frame = new T.Matrix4();
  /** The frame of a point on the sphere: x across, y up, z towards the viewer. */
  function frameAt(s: number, t: number, out: T.Matrix4) {
    const up = new T.Vector3(Math.sin(s) * Math.cos(t), Math.cos(s) * Math.cos(t), Math.sin(t));
    const across = new T.Vector3(Math.cos(s), -Math.sin(s), 0);
    const front = new T.Vector3().crossVectors(across, up);
    return out.makeBasis(across, up, front).setPosition(up);
  }
  function put(material: T.Material, geometry: T.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const local = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z);
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.applyMatrix4(local.premultiply(frame));
    const bag = bags.get(material);
    if (bag) bag.push(g);
    else bags.set(material, [g]);
  }
  /** A box standing on height y. */
  const box = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0) => put(m, new T.BoxGeometry(w, h, d), x, y + h / 2, z, rx);
  /** A box whose four walls carry whole windows. */
  function tower(m: T.Material, x: number, y: number, z: number, cols: number, rows: number, floors: number): [w: number, h: number, d: number] {
    const w = cols * BAY;
    const h = floors * FLOOR;
    const d = rows * BAY;
    const g = new T.BoxGeometry(w, h, d);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < 24; i++) uv.setXY(i, (uv.getX(i) * (i < 8 ? rows : cols)) / 4, (uv.getY(i) * floors) / 4);
    put(m, g, x, y + h / 2, z);
    return [w, h, d];
  }
  function mergeAll() {
    for (const [material, list] of bags) {
      const count = list.reduce((n, g) => n + g.getAttribute("position").count, 0);
      const merged = new T.BufferGeometry();
      for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]] as const) {
        const data = new Float32Array(count * size);
        let offset = 0;
        for (const g of list) {
          const { array } = g.getAttribute(name);
          data.set(array, offset);
          offset += array.length;
        }
        merged.setAttribute(name, new T.BufferAttribute(data, size));
      }
      const mesh = new T.Mesh(merged, material);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    bags.clear();
  }

  // ---- Pieces of the city ----
  const crown = new T.IcosahedronGeometry(1, 1);
  const trunk = new T.CylinderGeometry(0.0009, 0.0013, 0.008, 5);
  function tree(x: number, z: number, size: number, seed: number) {
    put(M.wood, trunk, x, 0.004, z);
    const leaf = pick(M.leaf, seed);
    put(leaf, crown.clone().scale(size, size * 1.15, size), x, 0.007 + size * 0.8, z, 0, seed * 6);
    put(leaf, crown.clone().scale(size * 0.68, size * 0.68, size * 0.68), x + size * 0.45, 0.006 + size * 0.5, z + size * 0.35, 0, seed * 3);
  }
  /** Flat roof: parapet, stair house and air units. */
  function flatRoof(x: number, y: number, z: number, w: number, d: number, seed: number) {
    box(M.roof, x, y, z, w + 0.0008, 0.0006, d + 0.0008);
    for (const side of [-1, 1]) {
      box(M.white, x, y, z + (side * d) / 2, w + 0.0022, 0.0022, 0.0012);
      box(M.white, x + (side * w) / 2, y, z, 0.0012, 0.0022, d + 0.0022);
    }
    box(M.stone, x - w * 0.18, y, z - d * 0.2, w * 0.34, 0.006, d * 0.22);
    box(M.white, x + w * 0.2, y, z + d * (seed * 0.4 - 0.1), 0.006, 0.0034, 0.005);
    box(M.slate, x + w * 0.2, y + 0.0034, z + d * (seed * 0.4 - 0.1), 0.004, 0.0005, 0.0035);
  }
  function apartment(x: number, z: number, cols: number, rows: number, floors: number, seed: number) {
    const wall = pick(M.walls, seed);
    box(M.stone, x, 0, z, cols * BAY + 0.0016, 0.0016, rows * BAY + 0.0016);
    const [w, h, d] = tower(wall, x, 0.0016, z, cols, rows, floors);
    const front = z + d / 2;
    box(M.green, x, 0.0016, front + 0.0002, 0.0062, 0.0092, 0.0012);
    box(M.glass, x, 0.0022, front + 0.0006, 0.0044, 0.0072, 0.0012);
    box(M.white, x, 0.0112, front + 0.0022, 0.0105, 0.0009, 0.005);
    flatRoof(x, h + 0.0016, z, w, d, seed);
  }
  /** A glass office: a glass core between thin floor plates. */
  function office(x: number, z: number, w: number, d: number, floors: number, seed: number) {
    const h = floors * 0.0105;
    box(M.glass, x, 0, z, w, h, d);
    if (night)
      for (let i = 0; i < floors; i++)
        if (random(seed * 31 + i, i * 3 + 1) > 0.5) box(M.late, x, i * 0.0105, z, w + 0.0004, 0.0105, d + 0.0004);
    for (let i = 0; i <= floors; i++) box(M.white, x, i * 0.0105, z, w + 0.0028, 0.0017, d + 0.0028);
    for (let i = 0; i <= 5; i++) {
      box(M.white, x - w / 2 + (i * w) / 5, 0, z + d / 2, 0.0008, h, 0.0012);
      box(M.white, x + w / 2, 0, z - d / 2 + (i * d) / 5, 0.0012, h, 0.0008);
      box(M.white, x - w / 2, 0, z - d / 2 + (i * d) / 5, 0.0012, h, 0.0008);
    }
    flatRoof(x, h + 0.0017, z, w, d, seed);
  }
  /** A house with a pitched roof whose eaves face the street. */
  function house(x: number, z: number, w: number, d: number, h: number, rise: number, wall: T.Material, roof: T.Material) {
    box(wall, x, 0, z, w, h, d);
    const gable = new T.Shape([new T.Vector2(-d / 2, 0), new T.Vector2(d / 2, 0), new T.Vector2(0, rise)]);
    put(wall, new T.ExtrudeGeometry(gable, { depth: w, bevelEnabled: false }), x - w / 2, h, z, 0, Math.PI / 2);
    const slope = Math.hypot(d / 2, rise) + 0.0024;
    const angle = Math.atan2(rise, d / 2);
    for (const side of [1, -1])
      put(roof, new T.BoxGeometry(w + 0.004, 0.0014, slope), x, h + rise / 2 + 0.0002, z + (side * d) / 4 + side * 0.0005, side * angle);
    box(M.sand, x + w * 0.28, h + rise * 0.3, z - d * 0.12, 0.0034, rise * 0.95, 0.0034);
    const front = z + d / 2;
    box(M.green, x, 0, front, 0.0044, 0.0082, 0.001);
    box(M.stone, x, 0, front + 0.0016, 0.007, 0.0011, 0.0034);
    for (const side of [-1, 1]) {
      box(M.white, x + side * w * 0.31, 0.0034, front, 0.0062, 0.0062, 0.0009);
      box(M.pane, x + side * w * 0.31, 0.0041, front + 0.0003, 0.0048, 0.0048, 0.0009);
    }
  }
  /** A medical cross, facing the viewer. */
  function cross(m: T.Material, x: number, y: number, z: number, size: number, depth: number) {
    box(m, x, y - size / 6, z, size, size / 3, depth);
    box(m, x, y - size / 2, z, size / 3, size, depth);
  }

  function clinic() {
    // Main building, a lower wing, the entrance canopy and the sign.
    const ribbon = M.ribbon;
    const [w, h, d] = tower(ribbon, -0.008, 0.0016, -0.008, 5, 4, 5);
    flatRoof(-0.008, h + 0.0016, -0.008, w, d, 0.3);
    const [w2, h2, d2] = tower(ribbon, 0.0285, 0.0016, -0.005, 2, 5, 2);
    flatRoof(0.0285, h2 + 0.0016, -0.005, w2, d2, 0.8);
    const front = -0.008 + d / 2;
    box(M.stone, 0, 0, -0.002, 0.084, 0.0016, 0.066);
    box(M.green, -0.008, 0.0016, front + 0.001, 0.021, 0.0125, 0.003);
    box(M.pane, -0.008, 0.0022, front + 0.0022, 0.016, 0.0095, 0.002);
    box(M.white, -0.008, 0.0022, front + 0.003, 0.0007, 0.0095, 0.0012);
    box(M.green, -0.008, 0.0135, front + 0.008, 0.03, 0.0018, 0.017);
    for (const side of [-1, 1]) box(M.white, -0.008 + side * 0.0132, 0.0016, front + 0.0145, 0.0011, 0.012, 0.0011);
    box(M.green, -0.008, 0.032, front + 0.0012, 0.0205, 0.0205, 0.003);
    cross(M.sign, -0.008, 0.0422, front + 0.003, 0.0132, 0.0016);
    // Rooftop helipad, and trees by the door.
    put(M.green, new T.CylinderGeometry(0.0095, 0.0095, 0.001, 28), 0.004, h + 0.0034, 0);
    put(M.white, new T.TorusGeometry(0.0072, 0.0005, 6, 28), 0.004, h + 0.0041, 0, Math.PI / 2);
    for (const bar of [-1, 1]) box(M.white, 0.004 + bar * 0.0024, h + 0.0038, 0, 0.0011, 0.0006, 0.007);
    box(M.white, 0.004, h + 0.0038, 0, 0.0048, 0.0006, 0.0011);
    tree(-0.037, 0.026, 0.0058, 0.2);
    tree(0.022, 0.029, 0.005, 0.6);
    tree(0.036, 0.028, 0.0056, 0.9);
  }

  function home() {
    house(-0.004, -0.008, 0.044, 0.034, 0.0165, 0.0155, M.cream, M.green);
    // A porch with a wheelchair ramp, hedges and a garden.
    box(M.white, -0.004, 0.0125, 0.0135, 0.018, 0.0012, 0.009);
    for (const side of [-1, 1]) box(M.white, -0.004 + side * 0.008, 0, 0.0172, 0.0009, 0.0125, 0.0009);
    put(M.stone, new T.BoxGeometry(0.022, 0.0009, 0.006), 0.016, 0.0009, 0.0185, 0, 0, -0.07);
    box(M.slate, 0.016, 0.0046, 0.0215, 0.022, 0.0005, 0.0005);
    for (const x of [0.006, 0.0125, 0.019, 0.0262]) box(M.slate, x, 0, 0.0215, 0.0005, 0.005, 0.0005);
    box(M.hedge, -0.0255, 0, 0.0145, 0.017, 0.0045, 0.0038);
    tree(-0.035, -0.004, 0.0082, 0.1);
    tree(0.033, -0.014, 0.0078, 0.5);
    tree(0.034, 0.011, 0.0052, 0.8);
  }

  function pharmacy() {
    const [w, h, d] = tower(M.brick, 0, 0.0155, -0.009, 5, 4, 2);
    const front = -0.009 + d / 2;
    box(M.cream, 0, 0, -0.009, w, 0.0155, d);
    flatRoof(0, h + 0.0155, -0.009, w, d, 0.6);
    // Shop windows, door, striped awning and the cross signs.
    for (const x of [-0.0165, 0.0165]) {
      box(M.green, x, 0.001, front, 0.0175, 0.0105, 0.0012);
      box(M.pane, x, 0.0022, front + 0.0005, 0.0158, 0.0083, 0.0012);
      for (let i = 0; i < 4; i++) box(i % 2 ? M.mint : M.amber, x - 0.0054 + i * 0.0036, 0.0024, front + 0.0009, 0.0022, 0.0034 + (i % 3) * 0.0009, 0.001);
    }
    box(M.green, 0, 0, front, 0.0085, 0.0115, 0.0012);
    box(M.glass, 0, 0.0008, front + 0.0005, 0.0064, 0.0096, 0.0012);
    for (let i = 0; i < 11; i++)
      put(i % 2 ? M.white : M.leafGreen, new T.BoxGeometry(w / 11, 0.0009, 0.0125), -w / 2 + ((i + 0.5) * w) / 11, 0.0132, front + 0.0052, 0.38);
    box(M.green, 0, 0.0172, front + 0.001, 0.0165, 0.0165, 0.0028);
    cross(M.sign, 0, 0.0254, front + 0.0026, 0.0108, 0.0014);
    tree(-0.036, 0.02, 0.0056, 0.4);
    tree(0.036, 0.02, 0.0056, 0.7);
    box(M.wood, 0.026, 0.0028, front + 0.0165, 0.011, 0.0009, 0.0032);
    for (const x of [0.022, 0.03]) box(M.slate, x, 0, front + 0.0165, 0.0008, 0.0028, 0.0028);
  }

  // ---- Lay the city out, block by block ----
  for (let j = -6; j < 9; j++)
    for (let i = -10; i < 10; i++) {
      const s = (i + 0.5) * BLOCK_S;
      const t = (j + 0.5) * BLOCK_T;
      const facing = Math.cos(s) * Math.cos(t) * Math.sin(TILT) + Math.sin(t) * Math.cos(TILT);
      if (facing < 0.04 || t < from) continue;
      frameAt(s, t, frame);
      const r = (n: number) => random(i * 1.7 + n, j * 2.3 + n * 0.7);
      const special = STOPS.findIndex((p) => Math.abs(p.s - s) < 0.01 && Math.abs(p.t - BLOCK_T / 2 - t) < 0.01);
      if (special >= 0) {
        [home, clinic, pharmacy][special]?.();
        continue;
      }
      const water = s - river(t);
      if (Math.abs(water) < 0.085) {
        // Trees along the bank that this block still has.
        const side = Math.sign(water) || 1;
        if (Math.abs(water) > 0.03) for (let k = 0; k < 4; k++) tree(side * 0.033, -0.028 + k * 0.019, 0.0048 + r(k) * 0.002, r(k + 4));
        continue;
      }
      if (isPark(i, j)) {
        for (let k = 0; k < 11; k++) tree((r(k) - 0.5) * 0.072, (r(k + 20) - 0.5) * 0.064, 0.0048 + r(k + 40) * 0.0038, r(k + 60));
        continue;
      }
      const kind = r(1);
      if (isQuiet(i, j) || kind < 0.26) {
        // Next to the route, houses stand back from it.
        const near = isQuiet(i, j) ? 0.007 : -0.012;
        const walls = [M.cream, M.white, M.sage, M.sand];
        const roofs = [M.slate, M.clay, M.green, M.slate];
        for (const [n, x] of [[0, -0.021], [1, 0.021]] as const) {
          house(x, near, 0.027, 0.026, 0.0125 + r(n + 8) * 0.004, 0.0105, pick(walls, r(n + 2)), pick(roofs, r(n + 5)));
          tree(x + 0.012, 0.027, 0.0046 + r(n) * 0.002, r(n + 9));
          tree(x - 0.014, 0.027, 0.004, r(n + 11));
        }
      } else if (kind < 0.46) {
        office(0.003, -0.004, 0.046, 0.044, 5 + Math.floor(r(3) * 4), r(4));
        tree(-0.034, 0.028, 0.0055, r(5));
        tree(0.036, 0.029, 0.005, r(6));
      } else {
        apartment(-0.0215, -0.004, 3, 5, 3 + Math.floor(r(3) * 5), r(7));
        apartment(0.0215, -0.001, 3, 4, 3 + Math.floor(r(4) * 4), r(8));
        tree(0, 0.031, 0.0046, r(5));
        tree(0.036, 0.031, 0.0044, r(6));
      }
    }
  mergeAll();

  // ---- Vehicles: built one unit long, driving towards +x ----
  const part = (group: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, rz = 0) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rz;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const outline = (points: Outline) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  const tyre = new T.CylinderGeometry(0.088, 0.088, 0.07, 20).rotateX(Math.PI / 2);
  const hub = new T.CylinderGeometry(0.048, 0.048, 0.076, 12).rotateX(Math.PI / 2);
  const spoke = new T.BoxGeometry(0.085, 0.016, 0.079);
  /** A vehicle: a side profile with width, windows, wheels and lights. */
  function vehicle({ body, trim, profile, windows, width, wheels, screen, nose, tail }: VehicleShape): Vehicle {
    const group = new T.Group();
    const half = width / 2;
    const shell = new T.ExtrudeGeometry(outline(profile), { depth: width - 0.05, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.025, bevelSegments: 4 });
    part(group, shell, body, 0, 0, -half + 0.025);
    for (const points of windows) part(group, new T.ExtrudeGeometry(outline(points), { depth: width + 0.006, bevelEnabled: false }), M.dark, 0, 0, -half - 0.003);
    const [a, b] = screen;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    part(group, new T.BoxGeometry(length * 0.86, 0.012, width * 0.84), M.dark, (a[0] + b[0]) / 2 + 0.02, (a[1] + b[1]) / 2 + 0.018, 0, Math.atan2(b[1] - a[1], b[0] - a[0]));
    part(group, new T.BoxGeometry(0.94, 0.045, width + 0.008), trim, 0, 0.125, 0);
    for (const side of [-1, 1]) {
      part(group, new T.BoxGeometry(0.03, 0.05, 0.07), M.amber, nose, 0.225, side * width * 0.36);
      part(group, new T.BoxGeometry(0.02, 0.085, 0.035), M.red, tail, 0.25, side * width * 0.42);
    }
    const spinning: T.Object3D[] = [];
    for (const x of wheels)
      for (const side of [-1, 1]) {
        const wheel = new T.Group();
        wheel.position.set(x, 0.088, side * (half - 0.015));
        part(wheel, tyre, M.dark, 0, 0, 0);
        part(wheel, hub, M.white, 0, 0, 0);
        part(wheel, spoke, M.slate, 0, 0, 0);
        group.add(wheel);
        spinning.push(wheel);
      }
    return { group, wheels: spinning };
  }
  const van = vehicle({
    body: M.van, trim: M.green, width: 0.42, wheels: [-0.29, 0.3], nose: 0.505, tail: -0.515,
    profile: [[-0.49, 0.1], [0.49, 0.1], [0.495, 0.23], [0.455, 0.285], [0.35, 0.315], [0.215, 0.5], [0.15, 0.525], [-0.44, 0.525], [-0.49, 0.48]],
    windows: [[[0.1, 0.325], [0.3, 0.325], [0.2, 0.465], [0.1, 0.465]], [[-0.17, 0.325], [0.07, 0.325], [0.07, 0.465], [-0.17, 0.465]], [[-0.44, 0.325], [-0.2, 0.325], [-0.2, 0.465], [-0.44, 0.465]]],
    screen: [[0.35, 0.315], [0.215, 0.5]],
  });
  // Green band, raised roof, beacon bar, mirrors and the accessibility sign on roof and sides.
  part(van.group, new T.BoxGeometry(0.8, 0.055, 0.428), M.leafGreen, -0.07, 0.262, 0);
  part(van.group, new T.BoxGeometry(0.5, 0.035, 0.32), M.white, -0.16, 0.56, 0);
  part(van.group, new T.BoxGeometry(0.05, 0.03, 0.2), M.amber, 0.13, 0.565, 0);
  for (const side of [-1, 1]) part(van.group, new T.BoxGeometry(0.035, 0.06, 0.05), M.dark, 0.27, 0.35, side * 0.24);
  const sign = document.createElement("canvas");
  sign.width = sign.height = 256;
  const g = sign.getContext("2d")!;
  g.fillStyle = "#0f4c3f";
  g.beginPath();
  g.roundRect(0, 0, 256, 256, 44);
  g.fill();
  g.strokeStyle = g.fillStyle = "#ffffff";
  g.lineWidth = 20;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  g.arc(112, 48, 18, 0, 7);
  g.fill();
  g.beginPath();
  g.moveTo(112, 82);
  g.lineTo(116, 142);
  g.lineTo(168, 142);
  g.lineTo(190, 198);
  g.lineTo(208, 192);
  g.moveTo(114, 108);
  g.lineTo(158, 108);
  g.stroke();
  g.beginPath();
  g.arc(116, 164, 52, 0.5, 4.2);
  g.stroke();
  const signMap = new T.CanvasTexture(sign);
  signMap.colorSpace = T.SRGBColorSpace;
  signMap.anisotropy = 8;
  const signMaterial = new T.MeshLambertMaterial({ map: signMap, transparent: true });
  const roofSign = part(van.group, new T.PlaneGeometry(0.27, 0.27), signMaterial, -0.17, 0.581, 0);
  roofSign.rotation.set(-Math.PI / 2, 0, 0);
  roofSign.castShadow = false;
  scene.add(van.group);

  const carShape: Omit<VehicleShape, "body"> = {
    trim: M.dark, width: 0.4, wheels: [-0.29, 0.29], nose: 0.5, tail: -0.51, screen: [[0.22, 0.27], [0.08, 0.39]],
    profile: [[-0.49, 0.1], [0.49, 0.1], [0.49, 0.22], [0.22, 0.27], [0.08, 0.39], [-0.24, 0.39], [-0.38, 0.28], [-0.49, 0.26]],
    windows: [[[-0.31, 0.28], [0.17, 0.28], [0.07, 0.365], [-0.22, 0.365]]],
  };
  const paints = [M.mint, M.slate, M.clay, M.white, M.sand, M.green, M.leafGreen];
  const cars = TRAFFIC.map(({ lane, way }, index) => {
    const car = vehicle({ ...carShape, body: paints[index % paints.length]! });
    scene.add(car.group);
    return { car, t: lane, way };
  });

  /** Put a vehicle on the street at (s, t), heading along (ds, dt). */
  const turn = new T.Matrix4();
  function place({ group: object, wheels }: Vehicle, s: number, t: number, ds: number, dt: number, size: number, travelled: number) {
    frameAt(s, t, frame);
    object.matrixAutoUpdate = false;
    object.matrix.copy(frame).multiply(turn.makeRotationY(-Math.atan2(dt, ds))).scale(new T.Vector3(size, size, size));
    for (const wheel of wheels) wheel.rotation.z = -travelled / (0.088 * Math.max(size, 0.001));
  }

  const buildings = scene.children.filter((object): object is T.Mesh => object instanceof T.Mesh && object !== ground);
  let vanShown = true;

  return {
    /** Match the page's projection: R pixels per sphere radius, horizon at `top`. */
    resize({ width, height, radius: R, top }) {
      renderer.setSize(width, height, false);
      camera.left = -width / 2 / R;
      camera.right = width / 2 / R;
      camera.top = (top + R) / R;
      camera.bottom = (top + R - height) / R;
      camera.updateProjectionMatrix();
    },
    /** Draw a frame: the van's place, heading, distance and size, and the cars' distance. */
    render({ s, t, headingS, headingT, travelled, size }, travel) {
      van.group.visible = vanShown && size > 0.004;
      place(van, s, t, headingS, headingT, size, travelled);
      for (const { car, t: street, way } of cars) {
        place(car, way * (travel - 1.1), street + way * 0.0075, way, 0, 0.034, travel);
      }
      renderer.render(scene, camera);
    },
    show(subject) {
      const car = typeof subject === "object" ? subject.car : -1;
      vanShown = subject === "van";
      cars.forEach((each, index) => (each.car.group.visible = index === car));
      // Shadows are part of the pictures, but not of the shapes.
      ground.visible = subject !== "shapes";
      for (const building of buildings) building.visible = car < 0;
      if (subject !== "van") return;
      // The city turns into obstacles: invisible, yet hiding what is behind them.
      const obstacle = new T.MeshBasicMaterial({ colorWrite: false });
      for (const building of buildings) {
        building.material = obstacle;
        building.castShadow = false;
      }
    },
  };
}
