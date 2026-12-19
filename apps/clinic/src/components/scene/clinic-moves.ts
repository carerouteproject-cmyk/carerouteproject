/**
 * What moves in the clinic's picture and when: a van brings a visitor in a wheelchair,
 * who rolls to the door and rides the elevator up, while a car and a walker go by.
 *
 * Shared by clinic-3d.ts, which photographs every moving thing along its path, and
 * clinic-stage.ts, which plays the photographs. A path is followed by a share from 0 to
 * 1; places are in the 3D scene's meters.
 */

/** Seconds of one full round. */
export const LOOP = 20;
/** The moment the still picture shows. The animation starts here, so nothing jumps. */
export const STILL_AT = 8.2;

/** A place on the ground and the turn around the vertical axis, in radians. */
export interface Pose {
  x: number;
  z: number;
  turn: number;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
/** How much of the time from `from` to `to` has passed, from 0 to 1. */
const during = (time: number, from: number, to: number) => clamp((time - from) / (to - from));

/** Where the van waits in the drop-off bay. */
const BAY = 7.2;
const ROAD_END = 25;
/** The van's share of its path when it is in the bay. */
const BAY_SHARE = (BAY + ROAD_END) / (2 * ROAD_END);

/** The van: along the street, into the bay and out again. */
function vanPose(share: number): Pose {
  const depth = (x: number) => 17.2 - 1.8 * (x < BAY ? smooth(clamp((x + 6) / (BAY + 6))) : 1 - smooth(clamp((x - BAY) / 11)));
  const x = -ROAD_END + share * 2 * ROAD_END;
  return { x, z: depth(x), turn: -Math.atan2(depth(x + 0.1) - depth(x - 0.1), 0.2) };
}

/** The visitor: from behind the van, along the pavement and up the tactile strip. */
function visitorPose(share: number): Pose {
  const [from, corner, radius, door] = [5.6, 13, 1.6, 3.7];
  const level = from - (-2 + radius);
  const bend = (Math.PI / 2) * radius;
  const rise = corner - radius - door;
  const gone = share * (level + bend + rise);
  if (gone < level) return { x: from - gone, z: corner, turn: -Math.PI / 2 };
  if (gone < level + bend) {
    const angle = (gone - level) / radius;
    return { x: -2 + radius - radius * Math.sin(angle), z: corner - radius + radius * Math.cos(angle), turn: -Math.PI / 2 - angle };
  }
  return { x: -2, z: corner - radius - (gone - level - bend), turn: -Math.PI };
}

/** Everything that follows a path on the ground, and how many photographs it needs. */
export const PATHS = {
  walker: { frames: 120, pose: (share: number): Pose => ({ x: 21 - share * 42, z: 11.3, turn: -Math.PI / 2 }) },
  visitor: { frames: 64, pose: visitorPose },
  van: { frames: 72, pose: vanPose },
  car: { frames: 40, pose: (share: number): Pose => ({ x: ROAD_END - share * 2 * ROAD_END, z: 20.2, turn: Math.PI }) },
};

/** The trees that sway. The others stand behind the building. */
export const SWAYING = ["tree0", "tree1", "tree2", "tree3", "tree4", "tree5"] as const;

/** One moving thing at a moment: how far along its path, and how visible. */
export interface Moment {
  share: number;
  alpha: number;
}

/** Visible except at the two ends of a path, where things come and go. */
const inside = (share: number, edge: number) => clamp(Math.min(share, 1 - share) / edge);

/**
 * Everything that moves, at a moment of the round.
 *
 * @param time - Seconds from 0 to LOOP.
 */
export function momentAt(time: number) {
  const arriving = 1 - (1 - during(time, 0, 4.2)) ** 2;
  const leaving = during(time, 10.6, 14.4) ** 2;
  const van = BAY_SHARE * arriving + (1 - BAY_SHARE) * leaving;
  const visitor = smooth(during(time, 5, 11.6)) * 0.5 + during(time, 5, 11.6) * 0.5;
  const car = during(time, 13.6, 18.4);
  // The walker is far from the visitor's way while the visitor crosses.
  const walker = (time / LOOP + 0.42) % 1;
  return {
    van: { share: van, alpha: inside(van, 0.07) },
    visitor: { share: visitor, alpha: during(time, 4.6, 5) * (1 - during(time, 11.1, 11.6)) },
    car: { share: car, alpha: inside(car, 0.07) },
    walker: { share: walker, alpha: inside(walker, 0.04) },
    /** How far the automatic doors are open. */
    doors: smooth(during(time, 9.4, 10.3)) - smooth(during(time, 12, 12.9)),
    /** The elevator: 0 on the ground floor, 1 on the top floor. */
    lift: 1 - smooth(during(time, 1, 4.5)) + smooth(during(time, 13.2, 17.2)),
    /** Whether the visitor is inside it. */
    riding: time >= 12.6 && time < 19.4 ? 1 : 0,
  };
}
