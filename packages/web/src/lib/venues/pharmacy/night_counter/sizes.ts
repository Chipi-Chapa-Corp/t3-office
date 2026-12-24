import { flat, type FloorPiece } from "../../../world/floors.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { jarAngle } from "../placing.ts";
import { COIL, coilAt, FLASK, KETTLE, MORTAR, onCounter, RING } from "../sizes.ts";
import { GROWN, grown } from "./growth.ts";
import { pave, ring, trace } from "./paving.ts";

const STEPS = 700;
const SUNK = 0.95;
const LANDING_LEVEL = (COIL.to - RING.top) * GROWN - SUNK;

export const BOARDS = { inner: 16.5, outer: 24.4 } as const;
export const HOME = { up: (COIL.from - RING.top) * GROWN - SUNK, radius: 4.15, wall: 4.7, kettle: (KETTLE.up - RING.top) * GROWN } as const;
export const BOWL = { floor: 3.2, radius: 3, rim: 4.85, reach: 3.5 } as const;
export const BUBBLE = { half: 1, foot: 0.12, stays: 4, rises: 5, waits: 4, sinks: 3 } as const;
export const MIRROR = { size: 27, stands: -RING.top * GROWN, nearest: 31, retreats: 5 } as const;
export const RULER = { before: 11.4, foot: 10.4, half: 0.8, thick: 0.12 } as const;
export const CRICKET = { hears: 9, comes: 5, patience: 4, still: 0.3 } as const;

export const MORTAR_FOOT = grown(onCounter(MORTAR.angle));
export const FLASK_FOOT = grown(onCounter(FLASK.angle));
export const START: Vec = [0, 0, 22.6];

const onRing = (angle: number, reach: number): Vec => [Math.sin(angle) * reach, 0, Math.cos(angle) * reach];
export const CRICKET_HOME = onRing(jarAngle(6) + 0.2, 22.2);
export const THIMBLE = onRing(jarAngle(0) - 0.14, 22.6);

const from = ([across, up, out]: Vec, [x, z]: readonly [number, number], along: number, rise = 0): Vec => [across + x * along, up + rise, out + z * along];

const RAMP: readonly [number, number] = [-Math.cos(MORTAR.angle), Math.sin(MORTAR.angle)];
export const RAMP_TURN = Math.atan2(RAMP[0], RAMP[1]);
export const RAMP_FRONT = from(MORTAR_FOOT, RAMP, RULER.before);
export const RAMP_WAY = [from(MORTAR_FOOT, RAMP, RULER.foot), from(MORTAR_FOOT, RAMP, 4.25, BOWL.rim), from(MORTAR_FOOT, RAMP, 2.3, BOWL.floor)] as const;

const [MOUTH, BEFORE] = [grown(coilAt(1)), grown(coilAt(0.999))];
const LENGTH = Math.hypot(MOUTH[0] - BEFORE[0], MOUTH[2] - BEFORE[2]);
const ONWARD: readonly [number, number] = [(MOUTH[0] - BEFORE[0]) / LENGTH, (MOUTH[2] - BEFORE[2]) / LENGTH];
export const LANDING_TURN = Math.atan2(ONWARD[0], ONWARD[1]);
export const BUBBLE_FOOT = from(FLASK_FOOT, ONWARD, 4.6);
export const LANDING = [from(FLASK_FOOT, ONWARD, 3.9, LANDING_LEVEL), from(FLASK_FOOT, ONWARD, 0, LANDING_LEVEL)] as const;

const inTheCoil = Array.from({ length: STEPS }, (_, i): Vec => {
  const [across, up, out] = grown(coilAt(1 - (i + 1) / STEPS));
  return [across, up - SUNK, out];
});
export const CLIMB: readonly Vec[] = [...trace(LANDING), ...inTheCoil];

export const FLOORS: readonly FloorPiece[] = [
  ...ring([0, 0, 0], BOARDS.inner, BOARDS.outer, 0.8),
  ...pave(trace(RAMP_WAY), RULER.half, 0.4),
  ...ring([MORTAR_FOOT[0], BOWL.floor, MORTAR_FOOT[2]], 0, BOWL.radius, 0.5),
  ...pave(CLIMB, 0.85, 0.5),
  ...ring([0, HOME.up, 0], 0, HOME.radius, 0.6),
];

const ROUND_TRIP = BUBBLE.stays + BUBBLE.rises + BUBBLE.waits + BUBBLE.sinks;

export function bubbleUp(clock: number): number {
  const since = clock % ROUND_TRIP;
  const { stays, rises, waits, sinks } = BUBBLE;
  const raised = since < stays ? 0 : since < stays + rises ? (since - stays) / rises : since < stays + rises + waits ? 1 : 1 - (since - stays - rises - waits) / sinks;
  return raised * raised * (3 - 2 * raised) * (LANDING_LEVEL - BUBBLE.foot);
}

export const BUBBLE_FLOOR: FloorPiece = {
  ...flat({ x0: BUBBLE_FOOT[0] - BUBBLE.half, x1: BUBBLE_FOOT[0] + BUBBLE.half, z0: BUBBLE_FOOT[2] - BUBBLE.half, z1: BUBBLE_FOOT[2] + BUBBLE.half }, BUBBLE.foot),
  lift: bubbleUp,
};

export function throughTheWindow([across, , out]: Vec): Vec {
  const inside = Math.hypot(across, out);
  const reach = MIRROR.nearest + (HOME.radius - inside) * MIRROR.retreats;
  return [(across / inside) * reach, MIRROR.stands, (out / inside) * reach];
}

export function isHome([across, up, out]: Vec): boolean {
  return Math.hypot(across, out) < HOME.wall && up > HOME.up - 1;
}

export function intoHome([across, up, out]: Vec): Vec {
  return [across / GROWN, up / GROWN + RING.top + HOME.up, out / GROWN];
}
