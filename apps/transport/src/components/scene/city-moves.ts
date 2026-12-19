/**
 * What moves in the city's picture and when: the accessible van stops, opens its door and
 * lowers its ramp, someone in a wheelchair rolls in, and they drive off. Two cars, a
 * walker and a sailing boat go by.
 *
 * Shared by city-3d.ts, which photographs every moving thing along its path, and
 * city-stage.ts, which plays the photographs. A path is followed by a share from 0 to 1.
 */
import { AVENUES, LANE, walk, type Spot } from "./city-ground";

/** Seconds of one full round. */
export const LOOP = 24;
/** The moment the still picture shows. The animation starts here, so nothing jumps. */
export const STILL_AT = 9.4;

/** A place, its height and the turn around the vertical axis, in radians. A car with no turn heads right. */
export interface Pose extends Spot {
  y: number;
  turn: number;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
/** How much of the time from `from` to `to` has passed, from 0 to 1. */
const during = (time: number, from: number, to: number) => clamp((time - from) / (to - from));

const ROAD_END = 30.5;
/** Where the van stops, and where its side door is. */
const STOP_X = 4.6;
export const DOOR_X = STOP_X - 0.2;
const STOP_SHARE = (STOP_X + ROAD_END) / (2 * ROAD_END);
/** The foot of the ramp on the pavement, and the floor inside the van. */
const RAMP_FOOT = 22;
const VAN_FLOOR = { z: 19.2, y: 0.62 };

/** Follow a line of points: the place at a share of it, facing the way it goes. */
function along(points: Spot[]): (share: number) => Pose {
  return (share) => {
    const exact = clamp(share) * (points.length - 1);
    const before = points[Math.min(points.length - 2, Math.floor(exact))]!;
    const after = points[Math.min(points.length - 2, Math.floor(exact)) + 1]!;
    const part = exact - Math.min(points.length - 2, Math.floor(exact));
    return {
      x: before.x + (after.x - before.x) * part,
      y: 0,
      z: before.z + (after.z - before.z) * part,
      turn: -Math.atan2(after.z - before.z, after.x - before.x),
    };
  };
}

/** The visitor: along the pavement, then up the ramp into the van. */
function visitorPose(share: number): Pose {
  const [from, lane, radius] = [DOOR_X + 5.4, 23.2, 1.1];
  const level = from - DOOR_X - radius;
  const bend = (Math.PI / 2) * radius;
  const up = lane - radius - VAN_FLOOR.z;
  const gone = share * (level + bend + up);
  if (gone < level) return { x: from - gone, y: 0.05, z: lane, turn: -Math.PI / 2 };
  if (gone < level + bend) {
    const angle = (gone - level) / radius;
    return { x: DOOR_X + radius - radius * Math.sin(angle), y: 0.05, z: lane - radius + radius * Math.cos(angle), turn: -Math.PI / 2 - angle };
  }
  const z = lane - radius - (gone - level - bend);
  return { x: DOOR_X, y: 0.05 + VAN_FLOOR.y * clamp((RAMP_FOOT - z) / (RAMP_FOOT - 19.7)), z, turn: -Math.PI };
}

/** Everything that follows a path, and how many photographs it needs. */
export const PATHS = {
  boat: { frames: 40, pose: (share: number): Pose => ({ x: -30 + share * 13.4, y: 0, z: 22.6, turn: 0 }) },
  /** From the back left corner, down the right street and home along the front avenue. */
  blue: {
    frames: 130,
    pose: along(
      walk([
        { x: -ROAD_END, z: AVENUES.back + LANE },
        { x: 11 - LANE, z: AVENUES.back + LANE },
        { x: 11 - LANE, z: AVENUES.front - LANE },
        { x: -ROAD_END, z: AVENUES.front - LANE },
      ]),
    ),
  },
  /** From the back right corner, down the left street and over the bridge. */
  yellow: {
    frames: 110,
    pose: along(
      walk([
        { x: ROAD_END, z: AVENUES.back - LANE },
        { x: -11 - LANE, z: AVENUES.back - LANE },
        { x: -11 - LANE, z: AVENUES.front - LANE },
        { x: -ROAD_END, z: AVENUES.front - LANE },
      ]),
    ),
  },
  walker: { frames: 110, pose: (share: number): Pose => ({ x: 30 - share * 38, y: 0.05, z: 13.2, turn: -Math.PI / 2 }) },
  van: { frames: 80, pose: (share: number): Pose => ({ x: -ROAD_END + share * 2 * ROAD_END, y: 0, z: AVENUES.front + LANE, turn: 0 }) },
  visitor: { frames: 60, pose: visitorPose },
};

/** The van while it waits: from closed to the door open and the ramp down. */
export const RAMP_FRAMES = 18;
export const STOP_POSE = PATHS.van.pose(STOP_SHARE);

/** The trees that sway: those that nothing passes behind. */
export const SWAYING = ["tree0", "tree1", "tree2", "tree3", "tree4"] as const;

/** Visible except at the two ends of a path, where things come and go. */
const inside = (share: number, edge: number) => clamp(Math.min(share, 1 - share) / edge);

/**
 * Everything that moves, at a moment of the round.
 *
 * @param time - Seconds from 0 to LOOP.
 */
export function momentAt(time: number) {
  const arriving = 1 - (1 - during(time, 0, 5)) ** 2;
  const leaving = during(time, 15.6, 20) ** 2;
  const van = STOP_SHARE * arriving + (1 - STOP_SHARE) * leaving;
  const rolling = during(time, 7.4, 13);
  const blue = during((time + 8) % LOOP, 0, 15);
  const yellow = during((time + 22) % LOOP, 0, 13);
  const walker = (time / LOOP + 0.5) % 1;
  const boat = (time / LOOP + 0.1) % 1;
  return {
    van: { share: van, alpha: inside(van, 0.06) },
    /** How far the ramp is down, while the van waits. Null when it drives. */
    ramp: time >= 5 && time < 15.6 ? smooth(during(time, 5.3, 7.3)) - smooth(during(time, 13.2, 15.2)) : null,
    visitor: { share: rolling * 0.6 + smooth(rolling) * 0.4, alpha: during(time, 3.4, 4) * (1 - during(time, 12.7, 13)) },
    blue: { share: blue, alpha: inside(blue, 0.04) },
    yellow: { share: yellow, alpha: inside(yellow, 0.04) },
    walker: { share: walker, alpha: inside(walker, 0.04) },
    boat: { share: boat, alpha: inside(boat, 0.08) },
  };
}
