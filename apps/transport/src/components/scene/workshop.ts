/**
 * The workshop where the 3D pieces are made: materials, simple shapes, buildings, trees,
 * vehicles and people. city-3d.ts arranges them into the city and the vehicles' pictures.
 *
 * The site never loads this file: scripts/render-rides.mjs photographs the result.
 * One unit is about one meter. A vehicle with no turn heads along x; a person looks along z.
 */
import * as T from "three";

/** A building's shape and look. */
export interface House {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wall: T.Material;
  /** A pitched roof in this color, or a flat one. */
  roof?: T.Material;
  /** Glass walls instead of single windows. */
  glass?: boolean;
  /** Makes the lit windows differ from building to building. */
  seed: number;
}

/**
 * Open a workshop with its own scene.
 *
 * @param night - Lit windows and lamps, for the page's dark mode.
 */
export function openWorkshop(night: boolean) {
  const scene = new T.Scene();
  const flat = (color: number) => new T.MeshLambertMaterial({ color });
  /** A surface that shines at night. */
  const shining = (color: number, light: number, strength = 1) =>
    new T.MeshLambertMaterial(night ? { color, emissive: light, emissiveIntensity: strength } : { color });
  const M = {
    white: flat(0xffffff), cream: flat(0xfbf3e8), sand: flat(0xf0dfc4), clay: flat(0xe3a27e), rose: flat(0xeec4b1), butter: flat(0xf6d99a),
    mist: flat(0xd9e4ea), stone: flat(0xdad7d1), path: flat(0xf1ede7), curb: flat(0xcfc7bc), road: flat(0x8f959b), slate: flat(0x55606a),
    dark: flat(0x252b33), wood: flat(0x9a7656), grass: flat(0xa9cf9f), lawn: flat(0x97c48f), hedge: flat(0x5c9a6c),
    roofs: [flat(0xc9592b), flat(0xb3482a), flat(0x8c5a45), flat(0x5f7683)],
    leaf: [flat(0x62a877), flat(0x82bd86), flat(0x4c9468)], autumn: flat(0xe9a04c),
    water: shining(0x8fcfe4, 0x2a6c8c, 0.25), foam: flat(0xe5f5fa),
    orange: flat(0xd9601a), blue: flat(0x3f7fb5), yellow: flat(0xf0b63c), teal: flat(0x2f8577), red: flat(0xc9453a), navy: flat(0x2d4760),
    skin: [flat(0xc98f6b), flat(0x8a5a3c), flat(0xe7b998)],
    amber: shining(0xffd48a, 0xffc56b), tail: shining(0xd8483c, 0xff4a3a, 0.8), rubber: flat(0x31373e), metal: flat(0xc3c9ce),
    pane: shining(0x8db3c4, 0xffd79a, 0.1), lit: shining(0xa9cbd9, 0xffcf85, 0.95), tower: shining(0x9fc6d8, 0x7fa9c9, 0.18), inside: shining(0x574c45, 0xffdca6, 0.55),
  };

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
  /** A round post standing on height y. */
  const post = (m: T.Material, x: number, y: number, z: number, r: number, h: number, parent?: T.Object3D, top = r) =>
    add(new T.CylinderGeometry(top, r, h, 20), m, x, y + h / 2, z, parent);
  const ball = (m: T.Material, x: number, y: number, z: number, r: number, parent?: T.Object3D) => add(new T.SphereGeometry(r, 22, 16), m, x, y, z, parent);
  const outline = (points: ReadonlyArray<readonly [number, number]>) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  /** A repeatable number from 0 to 1. */
  const random = (a: number, b: number) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };

  /** A flat shape, drawn from above, lying on height y. */
  function lying(m: T.Material, shape: T.Shape, y: number, h: number): T.Mesh {
    const mesh = add(new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 16 }), m, 0, y, 0);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }
  /** A flat slab with rounded corners, lying on height y. */
  function slab(m: T.Material, x: number, y: number, z: number, w: number, d: number, h: number, r: number): void {
    const shape = new T.Shape();
    const [a, b] = [w / 2, d / 2];
    shape.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b);
    shape.lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    lying(m, shape, y, h).position.set(x, y, z);
  }

  const crown = new T.IcosahedronGeometry(1, 2);
  function tree(x: number, z: number, size: number, seed: number, y = 0): T.Group {
    const group = new T.Group();
    group.position.set(x, y, z);
    scene.add(group);
    add(new T.CylinderGeometry(0.11, 0.16, size * 1.3, 8), M.wood, 0, size * 0.65, 0, group);
    const leaf = seed > 0.93 ? M.autumn : M.leaf[Math.floor(seed * 3) % 3]!;
    for (const [dx, dy, dz, k] of [[0, 0, 0, 1], [0.75, -0.35, 0.45, 0.66], [-0.7, -0.25, 0.3, 0.6], [0.1, 0.65, -0.2, 0.68]] as const)
      add(crown, leaf, dx * size, size * (1.75 + dy), dz * size, group).scale.setScalar(size * k);
    return group;
  }
  const bush = (x: number, z: number, size: number, y = 0) => add(crown, M.hedge, x, y + size * 0.5, z).scale.set(size * 1.2, size * 0.8, size);

  /** A building with windows on the two sides the viewer sees. */
  function house({ x, z, w, d, h, wall, roof, glass = false, seed }: House, y = 0): void {
    box(wall, x, y, z, w, h, d);
    const floors = Math.max(1, Math.round(h / (glass ? 1.5 : 2.1)));
    const step = h / floors;
    for (let f = 0; f < floors; f += 1) {
      for (const front of [true, false]) {
        const length = front ? w : d;
        const count = Math.max(1, Math.round(length / (glass ? 1.2 : 1.7)));
        for (let i = 0; i < count; i += 1) {
          const at = -length / 2 + ((i + 0.5) * length) / count;
          const lit = random(i + seed * 9 + (front ? 0 : 40), f * 3 + seed) > 0.52;
          const ww = glass ? length / count - 0.14 : 0.86;
          const wh = glass ? step - 0.22 : Math.min(1.15, step * 0.55);
          const bottom = y + f * step + (glass ? 0.12 : step * 0.28);
          const pane = lit ? M.lit : glass ? M.tower : M.pane;
          // The middle of the ground floor is the door.
          if (front && f === 0 && !glass && i === Math.floor(count / 2)) {
            box(M.roofs[Math.floor(seed * 7) % 4]!, x + at, y, z + d / 2, 0.95, 1.55, 0.14);
          } else if (front) {
            if (!glass) box(M.white, x + at, bottom - 0.09, z + d / 2, ww + 0.2, wh + 0.18, 0.1);
            box(pane, x + at, bottom, z + d / 2 + 0.02, ww, wh, 0.12);
          } else {
            if (!glass) box(M.white, x + w / 2, bottom - 0.09, z + at, 0.1, wh + 0.18, ww + 0.2);
            box(pane, x + w / 2 + 0.02, bottom, z + at, 0.12, wh, ww);
          }
        }
      }
    }
    if (roof) {
      const rise = Math.min(w, d) * 0.42;
      const gable = new T.ExtrudeGeometry(outline([[-w / 2 - 0.35, 0], [w / 2 + 0.35, 0], [0, rise]]), { depth: d + 0.7, bevelEnabled: false });
      add(gable, roof, x, y + h, z - d / 2 - 0.35);
      if (seed > 0.4) box(wall, x - w * 0.24, y + h, z - d * 0.2, 0.6, rise * 0.95, 0.6);
    } else {
      box(M.white, x, y + h, z, w + 0.3, 0.35, d + 0.3);
      box(M.stone, x, y + h + 0.2, z, w - 0.3, 0.18, d - 0.3);
      if (seed > 0.3) box(M.mist, x - w * 0.18, y + h + 0.3, z - d * 0.15, w * 0.3, 0.7, d * 0.3);
    }
  }

  // ---- Vehicles ----
  const bevel = { bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 5 };
  function wheels(group: T.Object3D, at: readonly number[], half: number, r: number): void {
    for (const x of at)
      for (const z of [-half, half])
        for (const [radius, width, material] of [[r, 0.32, M.rubber], [r * 0.6, 0.35, M.metal], [r * 0.2, 0.38, M.slate]] as const)
          add(new T.CylinderGeometry(radius, radius, width, 36), material, x, r, z, group).rotation.x = Math.PI / 2;
  }
  /** Lights, handles, mirrors and number plates, which make a simple body read as a car. */
  function details(group: T.Object3D, front: number, back: number, half: number, y: number, handles: readonly number[]): void {
    for (const z of [-half * 0.68, half * 0.68]) {
      box(M.amber, front, y, z, 0.12, 0.2, 0.42, group);
      box(M.tail, back, y, z, 0.12, 0.22, 0.34, group);
    }
    box(M.white, front + 0.02, y - 0.36, 0, 0.1, 0.16, 0.56, group);
    box(M.white, back - 0.02, y - 0.36, 0, 0.1, 0.16, 0.56, group);
    for (const x of handles) for (const z of [-half - 0.1, half + 0.1]) box(M.metal, x, y + 0.12, z, 0.3, 0.07, 0.05, group);
    for (const z of [-half - 0.22, half + 0.22]) box(M.rubber, front * 0.42, y + 0.36, z, 0.2, 0.2, 0.24, group);
  }

  /** A sedan. A taxi has a lit sign on its roof. */
  function car(paint: T.Material, taxi = false): T.Group {
    const group = new T.Group();
    scene.add(group);
    const body = outline([[-2.2, 0.36], [2.2, 0.36], [2.26, 0.72], [2.05, 0.98], [1.1, 1.1], [-1.75, 1.12], [-2.2, 1]]);
    add(new T.ExtrudeGeometry(body, { depth: 1.56, ...bevel }), paint, 0, 0, -0.78, group);
    const cabin = outline([[-1.6, 1.1], [1.15, 1.1], [0.4, 1.74], [-1.05, 1.74]]);
    add(new T.ExtrudeGeometry(cabin, { depth: 1.4, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }), M.dark, 0, 0, -0.7, group);
    box(paint, -0.34, 1.75, 0, 1.46, 0.08, 1.42, group);
    for (const z of [-0.76, 0.76]) box(paint, -0.28, 1.1, z, 0.1, 0.66, 0.04, group);
    box(M.slate, 0, 0.3, 0, 4.4, 0.12, 1.76, group);
    if (taxi) {
      box(M.amber, -0.3, 1.83, 0, 0.5, 0.22, 0.86, group);
      box(M.white, -0.1, 0.62, 0, 2.3, 0.16, 1.79, group);
    }
    details(group, 2.3, -2.28, 0.78, 0.68, [0.16, -1.1]);
    wheels(group, [-1.35, 1.35], 0.8, 0.4);
    return group;
  }

  /** A taller family car, for rides with a trained helper. */
  function careCar(paint: T.Material): T.Group {
    const group = new T.Group();
    scene.add(group);
    const body = outline([[-2.35, 0.42], [2.3, 0.42], [2.38, 0.95], [2.1, 1.22], [1.3, 1.36], [-2.3, 1.36]]);
    add(new T.ExtrudeGeometry(body, { depth: 1.72, ...bevel }), paint, 0, 0, -0.86, group);
    const cabin = outline([[-2.26, 1.34], [1.35, 1.34], [0.6, 2.18], [-2.1, 2.18]]);
    add(new T.ExtrudeGeometry(cabin, { depth: 1.54, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), M.dark, 0, 0, -0.77, group);
    box(paint, -0.75, 2.2, 0, 2.86, 0.1, 1.58, group);
    for (const z of [-0.84, 0.84]) for (const x of [-1.3, 0.05]) box(paint, x, 1.34, z, 0.12, 0.88, 0.04, group);
    for (const z of [-0.55, 0.55]) box(M.metal, -0.75, 2.34, z, 2.5, 0.06, 0.07, group);
    box(M.white, -0.1, 0.78, 0, 3.6, 0.14, 1.95, group);
    details(group, 2.42, -2.42, 0.86, 0.86, [0.1, -1.25]);
    wheels(group, [-1.45, 1.48], 0.88, 0.46);
    return group;
  }

  /** The wheelchair sign, as a picture. */
  function badge(): T.Material {
    const sign = document.createElement("canvas");
    sign.width = sign.height = 256;
    const g = sign.getContext("2d")!;
    g.fillStyle = "#a8430c";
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
    return new T.MeshLambertMaterial({ map, transparent: true, ...(night ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 } : {}) });
  }

  /** The accessible van. Its side door slides back and a ramp folds down to the pavement. */
  function van() {
    const group = new T.Group();
    scene.add(group);
    const side = outline([[-3, 0.5], [2.95, 0.5], [3, 1.25], [2.75, 1.6], [2.1, 1.8], [1.25, 2.95], [0.9, 3.1], [-2.7, 3.1], [-3, 2.85]]);
    add(new T.ExtrudeGeometry(side, { depth: 2.2, ...bevel }), M.white, 0, 0, -1.1, group);
    for (const points of [[[0.95, 1.9], [1.85, 1.9], [1.2, 2.75], [0.95, 2.75]], [[-2.7, 1.9], [-1.35, 1.9], [-1.35, 2.75], [-2.7, 2.75]]] as const)
      add(new T.ExtrudeGeometry(outline(points), { depth: 2.5, bevelEnabled: false }), M.dark, 0, 0, -1.25, group);
    box(M.dark, 1.83, 1.72, 0, 0.06, 1.3, 1.9, group).rotation.z = 0.64;
    box(M.orange, 0, 1.22, 0, 6.14, 0.34, 2.44, group);
    box(M.slate, 0, 0.42, 0, 5.9, 0.14, 2.3, group);
    details(group, 3.08, -3.08, 1.1, 0.98, []);
    wheels(group, [-1.95, 1.95], 1.12, 0.52);
    add(new T.PlaneGeometry(0.92, 0.92), badge(), -2.1, 1.42, 1.235, group).castShadow = false;
    // The doorway with the warm inside of the van, and a yellow rail to hold.
    box(M.inside, -0.2, 0.62, 1.16, 1.9, 2.25, 0.1, group);
    box(M.yellow, 0.58, 0.8, 1.2, 0.07, 1.7, 0.07, group);
    const door = new T.Group();
    group.add(door);
    box(M.white, -0.2, 0.6, 1.2, 2, 2.3, 0.1, door);
    box(M.orange, -0.2, 1.22, 1.21, 2, 0.34, 0.1, door);
    box(M.dark, -0.2, 1.9, 1.215, 1.5, 0.85, 0.1, door);
    box(M.metal, 0.56, 1.62, 1.27, 0.3, 0.08, 0.05, door);
    const hinge = new T.Group();
    hinge.position.set(-0.2, 0.62, 1.22);
    group.add(hinge);
    box(M.metal, 0, -0.04, 1.2, 1.5, 0.08, 2.4, hinge);
    for (const x of [-0.74, 0.74]) box(M.yellow, x, 0, 1.2, 0.08, 0.1, 2.4, hinge);
    for (let z = 0.4; z < 2.3; z += 0.38) box(M.slate, 0, 0.04, z, 1.3, 0.02, 0.09, hinge);
    /** Open the door, then fold the ramp down. 0 is closed, 1 is ready to roll in. */
    const open = (share: number) => {
      door.position.set(-1.95 * Math.min(1, share / 0.45), 0, share ? 0.08 : 0);
      const down = Math.max(0, (share - 0.4) / 0.6);
      hinge.visible = share > 0.38;
      hinge.rotation.x = -Math.PI / 2 + down * (Math.PI / 2 + 0.235);
    };
    open(0);
    return { group, open };
  }

  // ---- People ----
  /** A standing person who looks towards z. */
  function person(x: number, z: number, top: T.Material, skin: T.Material, hair: T.Material, turn = 0) {
    const group = new T.Group();
    group.position.set(x, 0.05, z);
    group.rotation.y = turn;
    scene.add(group);
    /** An arm or a leg that swings from its top. */
    const limb = (geometry: T.BufferGeometry, material: T.Material, dx: number, at: number, length: number) => {
      const joint = new T.Group();
      joint.position.set(dx, at, 0);
      group.add(joint);
      add(geometry, material, 0, -length, 0, joint);
      return joint;
    };
    const legs = [-0.15, 0.15].map((dx) => limb(new T.CapsuleGeometry(0.12, 0.62, 4, 14), M.slate, dx, 0.85, 0.43));
    add(new T.CapsuleGeometry(0.28, 0.5, 8, 20), top, 0, 1.12, 0, group);
    const arms = [-0.36, 0.36].map((dx) => limb(new T.CapsuleGeometry(0.085, 0.5, 6, 12), top, dx, 1.42, 0.3));
    ball(skin, 0, 1.76, 0, 0.22, group);
    add(new T.SphereGeometry(0.235, 22, 16, 0, 7, 0, 1.5), hair, 0, 1.79, -0.03, group);
    return { group, legs, arms };
  }

  /** Someone in a wheelchair, looking towards z. */
  function wheelchair(top: T.Material, skin: T.Material, hair: T.Material): T.Group {
    const chair = new T.Group();
    scene.add(chair);
    for (const x of [-0.42, 0.42]) {
      add(new T.TorusGeometry(0.44, 0.05, 10, 36), M.rubber, x, 0.5, 0, chair).rotation.y = Math.PI / 2;
      for (let i = 0; i < 3; i += 1) add(new T.BoxGeometry(0.02, 0.84, 0.03), M.metal, x, 0.5, 0, chair).rotation.x = (i * Math.PI) / 3;
      add(new T.CylinderGeometry(0.1, 0.1, 0.08, 14), M.rubber, x * 0.8, 0.14, 0.62, chair).rotation.z = Math.PI / 2;
    }
    box(M.orange, 0, 0.62, 0.05, 0.66, 0.1, 0.66, chair);
    box(M.orange, 0, 0.7, -0.3, 0.66, 0.72, 0.08, chair);
    box(M.slate, 0, 0.12, 0.74, 0.5, 0.06, 0.26, chair);
    add(new T.CapsuleGeometry(0.25, 0.42, 8, 20), top, 0, 1.12, -0.05, chair);
    for (const x of [-0.32, 0.32]) add(new T.CapsuleGeometry(0.08, 0.42, 6, 12), top, x, 1.08, 0.12, chair).rotation.x = -0.75;
    const thigh = add(new T.CapsuleGeometry(0.17, 0.5, 6, 14), M.navy, 0, 0.8, 0.28, chair);
    thigh.rotation.x = Math.PI / 2;
    thigh.scale.x = 1.5;
    add(new T.CapsuleGeometry(0.14, 0.4, 6, 14), M.navy, 0, 0.42, 0.62, chair).scale.x = 1.6;
    ball(skin, 0, 1.7, -0.02, 0.22, chair);
    add(new T.SphereGeometry(0.24, 22, 16, 0, 7, 0, 1.6), hair, 0, 1.73, -0.05, chair);
    return chair;
  }

  return { scene, M, add, box, post, ball, outline, random, lying, slab, tree, bush, house, car, careCar, van, person, wheelchair, night };
}

/** An open workshop. */
export type Workshop = ReturnType<typeof openWorkshop>;

/**
 * The sun or the moon, with soft shadows.
 *
 * @param scene - The scene to light.
 * @param night - Moonlight.
 * @param reach - Half the size of the area that gets shadows.
 */
export function light(scene: T.Scene, night: boolean, reach: number): void {
  scene.add(night ? new T.HemisphereLight(0xa9bfe6, 0x2c2420, 0.85) : new T.HemisphereLight(0xffffff, 0xe6d9cb, 2.15));
  const sun = night ? new T.DirectionalLight(0xb7cdf5, 0.85) : new T.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(-26, 46, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 150 });
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 5;
  scene.add(sun);
}
