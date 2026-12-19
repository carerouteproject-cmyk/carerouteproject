/**
 * The plan of Riverbend: where each zone, road and stop is, and the way between two zones.
 *
 * Shared by the 3D model (city-3d.ts), which builds the city on it, and the page's map,
 * which draws the route. Places are in the model's meters: x runs along the avenues and z
 * towards the viewer.
 */
import type { ZoneId } from "@careroute/domain";

/** A place on the ground. */
export interface Spot {
  x: number;
  z: number;
}

/** The two avenues and the two streets between them, by their middle line. */
export const AVENUES = { back: 0, front: 17 } as const;
export const STREETS = [-11, 11] as const;
/** Half the width of every road, and how far each lane is from the middle. */
export const ROAD_HALF = 2.8;
export const LANE = 1.4;
/** The island's edges. */
export const EDGE = { left: -32, right: 32, back: -16, front: 25 } as const;

/** Where the cars stop in each zone. */
export const STOPS: Record<ZoneId, Spot> = {
  hillcrest: { x: -22, z: AVENUES.back },
  northside: { x: 0, z: AVENUES.back },
  eastgate: { x: 22, z: AVENUES.back },
  lakeshore: { x: -24, z: AVENUES.front },
  "old-town": { x: 0, z: AVENUES.front },
  downtown: { x: 22, z: AVENUES.front },
};

/** How wide the turn at a corner is. */
const TURN = 2.2;

/**
 * The way between two zones along the roads, with rounded corners.
 *
 * @param from - The pickup zone.
 * @param to - The drop-off zone.
 * @returns Points close together, from stop to stop. Empty inside one zone.
 */
export function routeBetween(from: ZoneId, to: ZoneId): Spot[] {
  if (from === to) return [];
  const [a, b] = [STOPS[from], STOPS[to]];
  if (a.z === b.z) return walk([a, b]);
  const length = (street: number) => Math.abs(a.x - street) + Math.abs(b.x - street);
  const street = length(STREETS[1]) < length(STREETS[0]) ? STREETS[1] : STREETS[0];
  return walk([a, { x: street, z: a.z }, { x: street, z: b.z }, b]);
}

/** Points every half meter along straight lines, with each corner rounded. */
export function walk(corners: Spot[], turn = TURN): Spot[] {
  const points: Spot[] = [];
  const line = (a: Spot, b: Spot) => {
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) * 2));
    for (let i = 0; i < steps; i += 1) points.push({ x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps });
  };
  let at = corners[0]!;
  corners.slice(1).forEach((corner, index) => {
    const next = corners[index + 2];
    if (!next) {
      line(at, corner);
      points.push(corner);
      return;
    }
    const towards = (from: Spot, to: Spot): Spot => {
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      return { x: from.x + ((to.x - from.x) / length) * turn, z: from.z + ((to.z - from.z) / length) * turn };
    };
    const [start, end] = [towards(corner, at), towards(corner, next)];
    line(at, start);
    for (let i = 0; i < 8; i += 1) {
      const t = i / 8;
      const mix = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r;
      points.push({ x: mix(start.x, corner.x, end.x), z: mix(start.z, corner.z, end.z) });
    }
    at = end;
  });
  return points;
}
