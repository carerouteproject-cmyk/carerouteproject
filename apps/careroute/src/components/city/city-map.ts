/**
 * The geometry of the Riverbend city in the hero: streets, river, route and projection.
 *
 * The city sits on a sphere of radius 1. A street coordinate is a pair of angles:
 * `s` runs across the screen and `t` towards the viewer. The ground (city-stage.ts), the
 * city's picture (city-picture.ts) and the 3D scene it is taken from (city-3d.ts) share
 * this module, so they always line up.
 */

/** A point in street coordinates. */
export type StreetPoint = readonly [s: number, t: number];

/** How far the sphere is tilted towards the viewer. */
export const TILT = 0.62;
/** The size of a block, street included. */
export const BLOCK_S = 0.12;
export const BLOCK_T = 0.11;

/** One stop of the errand. The building stands on the block behind the stop. */
export interface Stop {
  s: number;
  t: number;
  /** Building height, for placing the label above it. */
  height: number;
}

/** Home, clinic and pharmacy, in the order the van visits them. */
export const STOPS: readonly [Stop, Stop, Stop] = [
  { s: -0.42, t: 0.11, height: 0.036 },
  { s: -0.06, t: -0.11, height: 0.075 },
  { s: 0.42, t: 0.11, height: 0.046 },
];

/** A car of the other traffic: its street, its direction and its head start. */
export interface Car {
  lane: number;
  way: 1 | -1;
  start: number;
}

/** The traffic keeps to streets that the van's route does not use. */
export const TRAFFIC: readonly Car[] = [
  { lane: 0.22, way: 1, start: 0 },
  { lane: 0.22, way: -1, start: 0.9 },
  { lane: -0.22, way: 1, start: 1.3 },
  { lane: -0.22, way: -1, start: 0.4 },
  { lane: 0.33, way: 1, start: 1.6 },
  { lane: -0.33, way: -1, start: 1.1 },
  { lane: 0.44, way: -1, start: 0.3 },
];
/** The streets with traffic. */
export const LANES: readonly number[] = [...new Set(TRAFFIC.map(({ lane }) => lane))];
/** How far a car drives, from one side of the city to the other. */
export const TRAVEL = 2.2;

/** Where a car is after a running time in seconds. */
export function carAt({ lane, way, start }: Car, time: number): { s: number; t: number; travel: number } {
  const travel = (start + time * 0.045) % TRAVEL;
  return { s: way * (travel - TRAVEL / 2), t: lane + way * 0.0075, travel };
}

/** A repeatable pseudo-random number from 0 to 1 for a pair of numbers. */
export function random(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** The river's center at depth t. */
export function river(t: number): number {
  return 0.13 + 0.08 * Math.sin(t * 7);
}

/** Tell whether block (i, j) is a park. */
export function isPark(i: number, j: number): boolean {
  return random(i + 3, j + 9) > 0.83;
}

/** Tell whether block (i, j) lies just in front of the route: it stays low, to hide nothing. */
export function isQuiet(i: number, j: number): boolean {
  const s = Math.abs((i + 0.5) * BLOCK_S);
  return (j === 1 && s > 0.2 && s < 0.5) || (j === -1 && s < 0.26);
}

/** A place on the route: the point, the heading and the index of the next path point. */
export interface RoutePlace {
  point: StreetPoint;
  next: number;
}

/** The van's route along the streets, with rounded corners. */
export class Route {
  readonly path: StreetPoint[] = [];
  private readonly lengths: number[] = [0];
  readonly total: number;
  /** The distance at which the van reaches the clinic. */
  readonly clinicAt: number;

  constructor() {
    const corners: StreetPoint[] = [[-0.42, 0.11], [-0.24, 0.11], [-0.24, -0.11], [-0.06, -0.11], [0.24, -0.11], [0.24, 0.11], [0.42, 0.11]];
    const CLINIC = 3;
    let clinicIndex = 0;
    corners.forEach((corner, index) => {
      const before = corners[index - 1];
      const after = corners[index + 1];
      if (!before || !after || index === CLINIC) {
        if (index === CLINIC) clinicIndex = this.path.length;
        this.path.push(corner);
        return;
      }
      const from = Route.towards(corner, before);
      const to = Route.towards(corner, after);
      for (let step = 0; step <= 10; step++) {
        const m = step / 10;
        const n = 1 - m;
        this.path.push([
          n * n * from[0] + 2 * n * m * corner[0] + m * m * to[0],
          n * n * from[1] + 2 * n * m * corner[1] + m * m * to[1],
        ]);
      }
    });
    for (let i = 1; i < this.path.length; i++) {
      this.lengths.push(this.lengths[i - 1]! + Route.distance(this.path[i - 1]!, this.path[i]!));
    }
    this.total = this.lengths[this.lengths.length - 1]!;
    this.clinicAt = this.lengths[clinicIndex]!;
  }

  private static distance(a: StreetPoint, b: StreetPoint): number {
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }

  /** The point where a corner's curve starts, on the way to a neighbor. */
  private static towards(corner: StreetPoint, neighbor: StreetPoint): StreetPoint {
    const scale = 0.035 / Route.distance(corner, neighbor);
    return [corner[0] + (neighbor[0] - corner[0]) * scale, corner[1] + (neighbor[1] - corner[1]) * scale];
  }

  /** Where a vehicle is and which way it points at a distance along the route. */
  pose(distance: number): { s: number; t: number; headingS: number; headingT: number } {
    const { point } = this.at(distance);
    const ahead = this.at(Math.max(0.006, distance + 0.006)).point;
    const behind = this.at(Math.min(this.total - 0.006, distance - 0.006)).point;
    return { s: point[0], t: point[1], headingS: ahead[0] - behind[0], headingT: ahead[1] - behind[1] };
  }

  /** The place at a distance along the route. */
  at(distance: number): RoutePlace {
    const wanted = Math.max(0, Math.min(this.total, distance));
    let next = this.lengths.findIndex((length) => length >= wanted - 1e-9);
    if (next < 1) next = 1;
    const start = this.lengths[next - 1]!;
    const share = Math.max(0, (wanted - start) / (this.lengths[next]! - start));
    const a = this.path[next - 1]!;
    const b = this.path[next]!;
    return { point: [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share], next };
  }
}

/** Turns street coordinates into pixels, for one canvas size. */
export class Projection {
  readonly radius: number;
  /** The horizon's top, in pixels. */
  readonly top: number;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.radius = Math.min(1050, Math.max(365, width * 0.62));
    this.top = width < 600 ? 86 : 92;
  }

  /** Project a point at a height above the street: x, y and how far it faces the viewer. */
  point(s: number, t: number, height = 0): [x: number, y: number, facing: number] {
    const k = 1 + height;
    const up = Math.cos(s) * Math.cos(t) * k;
    const near = Math.sin(t) * k;
    return [
      this.width / 2 + Math.sin(s) * Math.cos(t) * k * this.radius,
      this.top + this.radius - (up * Math.cos(TILT) - near * Math.sin(TILT)) * this.radius,
      up * Math.sin(TILT) + near * Math.cos(TILT),
    ];
  }
}
