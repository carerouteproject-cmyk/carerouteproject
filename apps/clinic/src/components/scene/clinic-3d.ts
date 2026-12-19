/**
 * The 3D model of the clinic for the page's hero: the building, its step-free entrance,
 * the glass elevator, the drop-off bay and the accessible van.
 *
 * The site never loads this file. scripts/render-clinic.mjs photographs the scene by day
 * and by night, and the page shows the photographs, so every computer sees the same
 * picture. It follows CareRoute's city (apps/careroute/src/components/city/city-3d.ts).
 *
 * Everything is built from simple shapes in code. One unit is about one meter; x runs
 * along the front of the building, y up and z towards the street.
 */
import * as T from "three";

/** Height of one floor. */
const FLOOR = 3.6;

/**
 * Draw the clinic on a canvas.
 *
 * @param canvas - The canvas to draw on. The background stays transparent.
 * @param width - Picture width in pixels.
 * @param height - Picture height in pixels.
 * @param night - Moonlight and lit windows, for the page's dark mode.
 */
export function drawClinic(canvas: HTMLCanvasElement, width: number, height: number, night: boolean): void {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();

  // Camera and light.
  const camera = new T.PerspectiveCamera(24, width / height, 1, 400);
  camera.position.set(58, 42, 92);
  camera.lookAt(-0.6, 4.4, 1);
  scene.add(night ? new T.HemisphereLight(0x9fbfe6, 0x1c2c3c, 0.8) : new T.HemisphereLight(0xffffff, 0xcddbe6, 2.1));
  const sun = night ? new T.DirectionalLight(0xb7cdf5, 0.8) : new T.DirectionalLight(0xfff4e2, 2.3);
  sun.position.set(-26, 46, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 140 });
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 5;
  scene.add(sun);

  // ---- Materials ----
  const flat = (color: number) => new T.MeshLambertMaterial({ color });
  /** A surface that shines at night. */
  const shining = (color: number, light: number, strength = 1) =>
    new T.MeshLambertMaterial(night ? { color, emissive: light, emissiveIntensity: strength } : { color });
  const M = {
    wall: flat(0xf6f8fa), warm: flat(0xe9dccb), band: flat(0xdfe8ef), white: flat(0xffffff),
    blue: flat(0x0b5f8a), sky: flat(0x7fb9d8), stone: flat(0xd5dce1), path: flat(0xeceff1), road: flat(0x8e9ba5),
    curb: flat(0xc3ccd3), slate: flat(0x55656f), dark: flat(0x22303a), wood: flat(0x9a7656), grass: flat(0x9cc9a4), hedge: flat(0x4f9170),
    leaf: [flat(0x5fa585), flat(0x7dbb98), flat(0x4b9273)], yellow: flat(0xf2bf4a), skin: [flat(0xc98f6b), flat(0x8a5a3c), flat(0xe7b998)],
    coral: flat(0xd9775d), amber: shining(0xffd48a, 0xffc56b),
    pane: shining(0x86b4c9, 0xffd79a, 0.1), lit: shining(0xa9cbd9, 0xffcf85, 0.95), lobby: shining(0x9cc7da, 0xffdca6, 0.8),
    sign: shining(0xffffff, 0xeaf6ff, 0.95), glass: shining(0xa8d3e6, 0x9ad4f5, 0.45),
  };

  // ---- Helpers ----
  function add(geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, parent: T.Object3D = scene): T.Mesh {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  /** A box standing on height y. */
  const box = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, parent?: T.Object3D) =>
    add(new T.BoxGeometry(w, h, d), m, x, y + h / 2, z, parent);
  /** A repeatable number from 0 to 1. */
  const random = (a: number, b: number) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  /** A flat slab with rounded corners, lying on height y. */
  function slab(m: T.Material, x: number, y: number, z: number, w: number, d: number, h: number, r: number): void {
    const shape = new T.Shape();
    const [a, b] = [w / 2, d / 2];
    shape.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b);
    shape.lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    const mesh = add(new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 12 }), m, x, y, z);
    mesh.rotation.x = -Math.PI / 2;
  }
  const crown = new T.IcosahedronGeometry(1, 2);
  function tree(x: number, z: number, size: number, seed: number): void {
    add(new T.CylinderGeometry(0.14, 0.2, 2.6, 8), M.wood, x, 1.3, z);
    const leaf = M.leaf[Math.floor(seed * 3) % 3]!;
    for (const [dx, dy, dz, k] of [[0, 0, 0, 1], [0.75, -0.35, 0.45, 0.66], [-0.7, -0.25, 0.3, 0.6], [0.1, 0.65, -0.2, 0.68]] as const) {
      const ball = add(crown, leaf, x + dx * size, 2.4 + size * (0.85 + dy), z + dz * size);
      ball.scale.setScalar(size * k);
    }
  }
  function bush(x: number, z: number, size: number): void {
    add(crown, M.hedge, x, size * 0.6 + 0.2, z).scale.set(size * 1.2, size * 0.8, size);
  }
  /** A medical cross facing the street. */
  function cross(m: T.Material, x: number, y: number, z: number, size: number): void {
    box(m, x, y - size / 6, z, size, size / 3, 0.18);
    box(m, x, y - size / 2, z, size / 3, size, 0.18);
  }

  // ---- The ground: a rounded island with lawn, path and street ----
  slab(M.curb, 0, -0.9, 3, 58, 42, 0.5, 5);
  slab(M.grass, 0, -0.4, 3, 57, 41, 0.4, 4.6);
  slab(M.path, 0, -0.35, 8.2, 47, 10, 0.4, 1);
  box(M.road, 0, -0.38, 18, 57, 0.4, 7);
  for (let x = -25; x <= 25; x += 5) box(M.white, x, 0.02, 18.9, 2.4, 0.02, 0.18);
  // The drop-off bay at the door: level with the path, marked in blue.
  box(M.sky, 6.5, 0.02, 15.3, 14, 0.03, 2.6);
  for (const x of [-0.5, 13.5]) box(M.white, x, 0.03, 15.3, 0.2, 0.03, 2.6);
  // A tactile strip leads from the bay to the door, with no step on the way.
  for (let z = 4.6; z < 13.8; z += 0.62) box(M.yellow, -2, 0.05, z, 0.95, 0.04, 0.5);

  // ---- The building ----
  /** A wing: walls, a ribbon of windows on every floor and a flat roof. */
  function wing(x: number, z: number, w: number, d: number, floors: number, seed: number): void {
    const h = floors * FLOOR;
    box(M.wall, x, 0, z, w, h, d);
    for (let f = 0; f < floors; f += 1) {
      const y = f * FLOOR + 1.05;
      for (let i = 0, n = Math.round(w / 2.1); i < n; i += 1) {
        const at = x - w / 2 + ((i + 0.5) * w) / n;
        const on = random(i + seed * 9, f * 3 + seed) > 0.52;
        box(M.white, at, y - 0.12, z + d / 2, 1.72, 1.94, 0.14);
        box(on ? M.lit : M.pane, at, y, z + d / 2 + 0.04, 1.48, 1.7, 0.14);
        box(M.white, at, y, z + d / 2 + 0.07, 0.07, 1.7, 0.14);
      }
      for (let i = 0, n = Math.round(d / 2.3); i < n; i += 1) {
        const at = z - d / 2 + ((i + 0.5) * d) / n;
        const on = random(i + seed * 5, f * 7 + seed) > 0.55;
        box(M.white, x + w / 2, y - 0.12, at, 0.14, 1.94, 1.72);
        box(on ? M.lit : M.pane, x + w / 2 + 0.04, y, at, 0.14, 1.7, 1.48);
      }
      // A thin ledge between floors.
      box(M.band, x, (f + 1) * FLOOR - 0.22, z, w + 0.35, 0.22, d + 0.35);
    }
    box(M.white, x, h, z, w + 0.5, 0.75, d + 0.5);
    box(M.stone, x, h + 0.45, z, w - 0.3, 0.32, d - 0.3);
  }
  wing(-8, -5.5, 17, 11, 4, 1);
  wing(13, -5, 17, 10, 2, 2);

  // Rooftops: plants, solar panels and air units.
  for (let i = 0; i < 4; i += 1) {
    const panel = box(M.blue, 8 + i * 3.1, 2 * FLOOR + 1.1, -5.5, 2.6, 0.12, 3.4);
    panel.rotation.x = 0.32;
  }
  box(M.white, -12, 4 * FLOOR + 0.77, -7, 3.4, 1.5, 2.6);
  box(M.white, -5, 4 * FLOOR + 0.77, -7.5, 2.2, 1.1, 2.2);
  box(M.slate, -5, 4 * FLOOR + 1.87, -7.5, 1.7, 0.1, 1.7);

  // The glass elevator tower, between the two wings, reaches every floor.
  box(M.glass, 2.6, 0, -1.6, 4, 4 * FLOOR + 2.2, 4);
  for (const dx of [-2, 2]) for (const dz of [-2, 2]) box(M.white, 2.6 + dx, 0, -1.6 + dz, 0.24, 4 * FLOOR + 2.2, 0.24);
  for (let f = 1; f <= 4; f += 1) box(M.white, 2.6, f * FLOOR - 0.1, -1.6, 4.2, 0.2, 4.2);
  box(M.white, 2.6, 4 * FLOOR + 2.2, -1.6, 4.7, 0.35, 4.7);
  box(M.blue, 2.6, 2 * FLOOR + 0.35, -1.35, 2.5, 2.7, 2.9);
  box(M.lit, 2.6, 2 * FLOOR + 0.65, 0.16, 1.9, 1.9, 0.1);

  // The entrance: a glass lobby with automatic doors at ground level, and a canopy.
  box(M.lobby, -4.5, 0, 1.6, 10, 3.1, 3.2);
  for (let i = 0; i <= 6; i += 1) box(M.white, -9.5 + (i * 10) / 6, 0, 3.2, 0.13, 3.1, 0.13);
  box(M.white, -4.5, 2.35, 3.22, 10, 0.1, 0.1);
  box(M.blue, -2, 0, 3.26, 2.9, 2.65, 0.12);
  for (const dx of [-0.66, 0.66]) box(M.glass, -2 + dx, 0.06, 3.34, 1.2, 2.45, 0.08);
  box(M.blue, -4.2, 3.1, 3.2, 12.6, 0.5, 6.4);
  box(M.white, -4.2, 3.6, 3.2, 12.2, 0.1, 6);
  for (const x of [-9.8, 1.4]) add(new T.CylinderGeometry(0.14, 0.14, 3.1, 16), M.white, x, 1.55, 5.9);

  // The sign on the main wing.
  box(M.blue, -13.6, 8.2, 0.12, 4.3, 4.3, 0.3);
  cross(M.sign, -13.6, 10.35, 0.36, 2.7);

  // ---- The accessible van in the bay, with its side ramp down ----
  const van = new T.Group();
  van.position.set(7.2, 0.05, 15.4);
  scene.add(van);
  const side = new T.Shape(([[-3, 0.5], [2.95, 0.5], [3, 1.25], [2.75, 1.6], [2.1, 1.8], [1.25, 2.95], [0.9, 3.1], [-2.7, 3.1], [-3, 2.85]] as const).map(([x, y]) => new T.Vector2(x, y)));
  add(new T.ExtrudeGeometry(side, { depth: 2.2, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 4 }), M.white, 0, 0, -1.1, van);
  for (const points of [[[0.75, 1.9], [1.8, 1.9], [1.1, 2.8], [0.75, 2.8]], [[-2.6, 1.9], [-1.2, 1.9], [-1.2, 2.8], [-2.6, 2.8]]] as const) {
    const glass = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    add(new T.ExtrudeGeometry(glass, { depth: 2.5, bevelEnabled: false }), M.dark, 0, 0, -1.25, van);
  }
  const windshield = box(M.dark, 1.83, 1.72, 0, 0.06, 1.3, 1.9, van);
  windshield.rotation.z = 0.64;
  box(M.blue, 0, 1.3, 0, 6.1, 0.3, 2.46, van);
  box(M.amber, 2.98, 0.95, 0.75, 0.12, 0.3, 0.4, van);
  box(M.amber, 2.98, 0.95, -0.75, 0.12, 0.3, 0.4, van);
  // The open door shows the inside of the van.
  box(M.dark, -0.25, 0.62, -1.18, 1.6, 2.2, 0.12, van);
  for (const x of [-1.85, 1.9])
    for (const z of [-1.1, 1.1]) {
      const tyre = add(new T.CylinderGeometry(0.52, 0.52, 0.34, 28), M.dark, x, 0.5, z, van);
      tyre.rotation.x = Math.PI / 2;
      add(new T.CylinderGeometry(0.28, 0.28, 0.38, 20), M.stone, x, 0.5, z, van).rotation.x = Math.PI / 2;
    }
  // The accessibility sign on the van's street side.
  const sign = document.createElement("canvas");
  sign.width = sign.height = 256;
  const g = sign.getContext("2d")!;
  g.fillStyle = "#0b5f8a";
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
  for (const [x, y] of [[112, 82], [116, 142], [168, 142], [190, 198], [208, 192]] as const) g.lineTo(x, y);
  g.moveTo(114, 108);
  g.lineTo(158, 108);
  g.stroke();
  g.beginPath();
  g.arc(116, 164, 52, 0.5, 4.2);
  g.stroke();
  const map = new T.CanvasTexture(sign);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const badge = new T.MeshLambertMaterial({ map, transparent: true, ...(night ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 } : {}) });
  const onSide = add(new T.PlaneGeometry(1.35, 1.35), badge, -0.25, 2.28, 1.24, van);
  onSide.castShadow = false;
  const onGround = add(new T.PlaneGeometry(2, 2), badge, 11.8, 0.07, 15.3);
  onGround.rotation.x = -Math.PI / 2;
  onGround.castShadow = false;

  // ---- People ----
  /** A person standing at (x, z), turned by `turn`. */
  function person(x: number, z: number, top: T.Material, skin: T.Material, hair: T.Material, turn = 0): T.Group {
    const group = new T.Group();
    group.position.set(x, 0.05, z);
    group.rotation.y = turn;
    scene.add(group);
    for (const dx of [-0.15, 0.15]) add(new T.CapsuleGeometry(0.12, 0.62, 4, 10), M.slate, dx, 0.42, 0, group);
    add(new T.CapsuleGeometry(0.28, 0.5, 6, 14), top, 0, 1.12, 0, group);
    for (const dx of [-0.36, 0.36]) add(new T.CapsuleGeometry(0.085, 0.5, 4, 8), top, dx, 1.12, 0.05, group);
    add(new T.SphereGeometry(0.22, 18, 14), skin, 0, 1.76, 0, group);
    add(new T.SphereGeometry(0.235, 18, 14, 0, 7, 0, 1.5), hair, 0, 1.79, -0.03, group);
    return group;
  }
  person(0.2, 7.2, M.white, M.skin[1]!, M.dark, 0.5);
  person(-7.6, 9.6, M.coral, M.skin[2]!, M.stone, 0.9);
  person(-8.6, 9.9, M.blue, M.skin[0]!, M.dark, 1.1);
  // A visitor in a wheelchair on the step-free path.
  const chair = new T.Group();
  chair.position.set(-2, 0.05, 9.6);
  chair.rotation.y = Math.PI + 0.55;
  scene.add(chair);
  for (const x of [-0.42, 0.42]) {
    const wheel = add(new T.TorusGeometry(0.44, 0.05, 8, 28), M.dark, x, 0.5, 0, chair);
    wheel.rotation.y = Math.PI / 2;
  }
  box(M.blue, 0, 0.62, 0.05, 0.66, 0.1, 0.66, chair);
  box(M.blue, 0, 0.7, -0.3, 0.66, 0.72, 0.08, chair);
  add(new T.CapsuleGeometry(0.25, 0.42, 6, 14), M.yellow, 0, 1.12, -0.05, chair);
  const thigh = add(new T.CapsuleGeometry(0.17, 0.5, 4, 10), M.slate, 0, 0.8, 0.28, chair);
  thigh.rotation.x = Math.PI / 2;
  thigh.scale.x = 1.5;
  add(new T.CapsuleGeometry(0.14, 0.4, 4, 10), M.slate, 0, 0.42, 0.62, chair).scale.x = 1.6;
  add(new T.SphereGeometry(0.22, 18, 14), M.skin[2]!, 0, 1.7, -0.02, chair);
  add(new T.SphereGeometry(0.24, 18, 14, 0, 7, 0, 1.6), M.stone, 0, 1.73, -0.05, chair);

  // ---- Garden: trees, hedges, benches and lamps ----
  tree(-24, 1, 2.1, 0.1);
  tree(-21.5, -8, 2.5, 0.5);
  tree(-24.5, -12, 2.2, 0.9);
  tree(25, -3, 2.2, 0.4);
  tree(24.5, 6.5, 1.9, 0.8);
  tree(-21.5, 9.5, 1.7, 0.7);
  tree(17, 3.4, 1.4, 0.2);
  tree(10.2, 3.2, 1.3, 0.6);
  for (let i = 0; i < 7; i += 1) bush(6.4 + i * 2.4, 1.7, 0.85 + random(i, 3) * 0.25);
  for (let i = 0; i < 4; i += 1) bush(-17.6 + i * 1.9, 1.7, 0.8 + random(i, 8) * 0.25);
  for (const x of [-13.6, 8.4]) {
    box(M.wood, x, 0.5, 6.2, 2.8, 0.14, 0.8);
    box(M.wood, x, 0.75, 5.8, 2.8, 0.55, 0.12);
    for (const dx of [-1.1, 1.1]) box(M.slate, x + dx, 0, 6.2, 0.14, 0.5, 0.7);
  }
  for (const x of [-17, 19]) {
    add(new T.CylinderGeometry(0.07, 0.1, 4.4, 10), M.slate, x, 2.2, 12.4);
    add(new T.SphereGeometry(0.34, 18, 14), M.amber, x, 4.6, 12.4);
  }
  if (night) {
    // Warm light from the lobby and the lamps.
    for (const [x, y, z, strength] of [[-4.5, 2.4, 6.5, 90], [-17, 4.6, 12.4, 60], [19, 4.6, 12.4, 60], [4.8, 1.6, 5, 14]] as const) {
      const lamp = new T.PointLight(0xffd7a0, strength, 26);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
  }

  renderer.render(scene, camera);
}
