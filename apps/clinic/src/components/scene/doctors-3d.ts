/**
 * The doctors' portraits, modelled in 3D in the same style as the clinic. The doctors are
 * fictional, so these are drawings on purpose, never photographs of real people.
 *
 * The site never loads this file: scripts/render-clinic.mjs photographs each portrait.
 */
import * as T from "three";

/** How one doctor looks. */
interface Look {
  skin: number;
  hair: number;
  shirt: number;
  style: "round" | "short" | "bob" | "side" | "long" | "curly";
  glasses?: boolean;
  beard?: boolean;
  lips?: number;
}

/** Each doctor's look, by the id in the clinic's catalog (packages/db/src/seed/clinic.ts). */
export const DOCTOR_LOOKS: Record<string, Look> = {
  "dr-amara-okafor": { skin: 0x8a5638, hair: 0x1d1715, shirt: 0xf2bf4a, style: "round", lips: 0x8f3f3a },
  "dr-lucas-moreau": { skin: 0xf0c3a2, hair: 0x6b4429, shirt: 0x7fb9d8, style: "short", beard: true },
  "dr-hana-sato": { skin: 0xf4cfae, hair: 0x17161b, shirt: 0xd9775d, style: "bob", lips: 0xc4625a },
  "dr-elias-brandt": { skin: 0xf1c6a8, hair: 0xb9bec2, shirt: 0x0b5f8a, style: "side", glasses: true },
  "dr-priya-raman": { skin: 0xb87a53, hair: 0x1f1614, shirt: 0x2f8f78, style: "long", glasses: true, lips: 0xa04a45 },
  "dr-mateo-silva": { skin: 0xd09a72, hair: 0x2b1c15, shirt: 0x86a9c4, style: "curly" },
};

/**
 * Draw one portrait on a canvas with a transparent background.
 *
 * @param canvas - The canvas to draw on.
 * @param size - Width and height in pixels.
 * @param look - How the doctor looks.
 */
export function drawDoctor(canvas: HTMLCanvasElement, size: number, look: Look): void {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(22, 1, 1, 60);
  camera.position.set(1.6, 0.5, 13.4);
  camera.lookAt(0, -0.62, 0);
  scene.add(new T.HemisphereLight(0xffffff, 0xd8c8bd, 2));
  const key = new T.DirectionalLight(0xfff3e2, 2);
  key.position.set(-4, 6, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 24 });
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 6;
  scene.add(key);
  const rim = new T.DirectionalLight(0xbfe0f5, 1.1);
  rim.position.set(6, 3, -4);
  scene.add(rim);

  const paint = (color: number, roughness = 0.75) => new T.MeshStandardMaterial({ color, roughness });
  const skin = paint(look.skin, 0.62);
  const hair = paint(look.hair, 0.55);
  const dark = paint(0x231a18, 0.3);
  const white = paint(0xffffff, 0.8);
  const shade = new T.Color(look.skin).multiplyScalar(0.82).getHex();
  const add = (geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0): T.Mesh => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const ball = (m: T.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => {
    const mesh = add(new T.SphereGeometry(1, 48, 36), m, x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };
  const tube = (points: Array<[number, number, number]>, radius: number, m: T.Material) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 48, radius, 12), m);

  // Head, ears and neck.
  ball(skin, 0, 0, 0, 1, 1.12, 0.98);
  ball(skin, 0, -0.5, 0.12, 0.78, 0.68, 0.78);
  for (const side of [-1, 1]) ball(skin, side * 0.99, -0.08, -0.04, 0.17, 0.26, 0.15);
  add(new T.CylinderGeometry(0.42, 0.5, 1.1, 32), paint(shade), 0, -1.35, -0.08);

  // Face.
  for (const side of [-1, 1]) {
    ball(white, side * 0.36, 0.02, 0.875, 0.128, 0.138, 0.075);
    ball(dark, side * 0.35, 0.015, 0.925, 0.088, 0.108, 0.046);
    ball(paint(0xffffff, 0.2), side * 0.35 + 0.035, 0.055, 0.972, 0.024);
    tube([[side * 0.21, 0.31, 0.93], [side * 0.37, 0.37, 0.89], [side * 0.54, 0.3, 0.79]], 0.034, hair);
    ball(paint(new T.Color(look.skin).lerp(new T.Color(0xe2685a), 0.12).getHex()), side * 0.5, -0.3, 0.755, 0.17, 0.12, 0.05);
  }
  ball(skin, 0, -0.18, 1, 0.115, 0.12, 0.12);
  const lips = paint(look.lips ?? new T.Color(look.skin).multiplyScalar(0.55).getHex(), 0.5);
  tube([[-0.28, -0.46, 0.885], [-0.12, -0.555, 0.94], [0.12, -0.555, 0.94], [0.28, -0.46, 0.885]], look.lips ? 0.045 : 0.034, lips);

  // Hair.
  /** A cap of hair over the top and back of the head. */
  const cap = (grow: number, cover: number, tilt: number) => {
    const mesh = add(new T.SphereGeometry(1, 64, 48, 0, Math.PI * 2, 0, cover), hair, 0, 0.05, -0.04);
    mesh.scale.set(1.03 * grow, 1.15 * grow, 1.03 * grow);
    mesh.rotation.x = tilt;
  };
  const curls = (count: number, radius: number, size: number, low: number) => {
    for (let i = 0; i < count; i += 1) {
      // Points spread evenly over a sphere; the face stays free.
      const y = 1 - (2 * (i + 0.5)) / count;
      const turn = i * 2.39996;
      const ring = Math.sqrt(1 - y * y);
      const [x, z] = [Math.cos(turn) * ring, Math.sin(turn) * ring];
      if (y < low || (z > 0.25 && y < 0.56)) continue;
      ball(hair, x * radius, y * radius * 1.08 + 0.08, z * radius - 0.06, size);
    }
  };
  if (look.style === "round") {
    ball(hair, 0, 0.62, -0.35, 1.28, 1.02, 1.08);
    ball(hair, 0, 0.1, -0.5, 1.2, 1.02, 0.86);
    cap(1.05, 1.15, -0.28);
  } else if (look.style === "short") {
    cap(1.05, 1.42, -0.5);
    for (const [x, y, z, r] of [[-0.42, 0.98, 0.42, 0.34], [0, 1.08, 0.46, 0.38], [0.42, 0.98, 0.4, 0.34]] as const) ball(hair, x, y, z, r * 1.25, r * 0.8, r);
    for (const side of [-1, 1]) ball(hair, side * 0.95, 0.22, 0.08, 0.1, 0.34, 0.26);
  } else if (look.style === "side") {
    cap(1.04, 1.36, -0.52);
    const sweep = ball(hair, 0.2, 0.98, 0.38, 0.72, 0.26, 0.42);
    sweep.rotation.z = -0.24;
    for (const side of [-1, 1]) ball(hair, side * 0.95, 0.2, 0.04, 0.1, 0.32, 0.28);
  } else if (look.style === "bob") {
    cap(1.09, 1.5, -0.36);
    ball(hair, 0, -0.2, -0.4, 1.14, 1.05, 0.78);
    for (const side of [-1, 1]) ball(hair, side * 0.97, -0.28, 0.16, 0.23, 0.78, 0.46);
    const fringe = ball(hair, 0, 0.72, 0.62, 0.82, 0.28, 0.42);
    fringe.rotation.x = 0.35;
  } else if (look.style === "long") {
    cap(1.08, 1.46, -0.46);
    ball(hair, 0, -0.75, -0.55, 1.12, 1.5, 0.6);
    for (const side of [-1, 1]) {
      ball(hair, side * 0.98, -0.45, 0, 0.23, 1.05, 0.42);
      const lock = ball(hair, side * 0.5, 0.8, 0.56, 0.56, 0.24, 0.36);
      lock.rotation.z = side * -0.5;
    }
  } else {
    cap(1.03, 1.35, -0.45);
    curls(190, 1.08, 0.2, 0.06);
  }
  if (look.beard) {
    const beard = add(new T.SphereGeometry(1, 64, 48, 0, Math.PI * 2, 1.32, Math.PI - 1.32), hair, 0, -0.5, 0.11);
    beard.scale.set(0.83, 0.75, 0.83);
    ball(skin, 0, -0.47, 0.83, 0.3, 0.13, 0.16);
    tube([[-0.24, -0.46, 0.97], [0, -0.56, 1.0], [0.24, -0.46, 0.97]], 0.036, lips);
    tube([[-0.34, -0.4, 0.92], [0, -0.33, 1.0], [0.34, -0.4, 0.92]], 0.06, hair);
  }
  if (look.glasses) {
    const frame = paint(0x22303a, 0.35);
    for (const side of [-1, 1]) {
      const lens = add(new T.TorusGeometry(0.265, 0.028, 14, 48), frame, side * 0.36, 0, 1.03);
      lens.rotation.y = side * 0.16;
      tube([[side * 0.62, 0.05, 0.98], [side * 0.97, 0.06, 0.5], [side * 1.06, 0.02, -0.02]], 0.026, frame);
    }
    tube([[-0.1, 0.04, 1.07], [0, 0.07, 1.1], [0.1, 0.04, 1.07]], 0.026, frame);
  }

  // Shirt, white coat and stethoscope.
  const outline = (grow: number) =>
    ([[0.4, 0.3], [0.62, 0.12], [1.05, -0.08], [1.42, -0.42], [1.58, -1], [1.62, -2.4]] as const).map(([x, y]) => new T.Vector2(x * grow, y));
  const smooth = (grow: number) => new T.SplineCurve(outline(grow)).getPoints(40);
  const shirt = add(new T.LatheGeometry(smooth(0.97), 64), paint(look.shirt), 0, -1.72, -0.06);
  shirt.scale.set(1.12, 1, 0.74);
  const gap = 0.34;
  const coatCloth = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: T.DoubleSide, emissive: 0xeaf2f8, emissiveIntensity: 0.22 });
  const coat = add(new T.LatheGeometry(smooth(1.03), 96, gap, Math.PI * 2 - gap * 2), coatCloth, 0, -1.72, -0.06);
  coat.scale.set(1.12, 1, 0.76);
  // A soft fabric: its own shadow would turn the white gray.
  coat.receiveShadow = false;
  for (const side of [-1, 1]) {
    const lapel = new T.Shape([new T.Vector2(0, 0), new T.Vector2(side * 0.42, -0.2), new T.Vector2(side * 0.5, -0.62), new T.Vector2(side * 0.12, -1.25)]);
    const cloth = add(new T.ExtrudeGeometry(lapel, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }), coatCloth, side * 0.3, -1.55, 0.6);
    cloth.rotation.x = -0.5;
  }
  const tubing = paint(0x2b3a45, 0.4);
  tube([[-0.5, -1.5, -0.2], [-0.62, -1.72, 0.42], [-0.6, -2.15, 1.02], [-0.45, -2.6, 1.24]], 0.052, tubing);
  tube([[0.5, -1.5, -0.2], [0.62, -1.72, 0.42], [0.6, -2.15, 1.02], [0.5, -2.75, 1.26]], 0.052, tubing);
  const disc = add(new T.CylinderGeometry(0.17, 0.17, 0.08, 32), paint(0xc7d2d9, 0.25), -0.45, -2.66, 1.28);
  disc.rotation.x = Math.PI / 2;

  renderer.render(scene, camera);
}
