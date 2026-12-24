import type { Block, Setting } from "../../elsewhere/elsewhere.ts";
import { flat } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";

export const ROOM = { halfWidth: 18, front: -14, back: 14, height: 3 } as const;
export const CONSOLE = { halfWidth: 3.1, out: -13.45, deep: 0.8, high: 0.92 } as const;
export const TUBE_AT = [-2.4, -0.95, 0.95, 2.4] as const;
export const POSTS_AT = { up: 1.35, out: -12.75 } as const;
export const SLIP_AT: Vec = [0, 1.62, -13.715];
export const BEHIND_YOU: Vec = [0, 0, -9.2];
export const URN: Vec = [16.9, 0, -11];
export const LIFT = { out: -10.8, halfWidth: 0.9, depth: 2, high: 2.3 } as const;
export const BESIDE_YOURS: Vec = [-3.6, 0, -8.6];

const COLUMNS = [3.6, 6.8, 10, 13.2] as const;
const ROWS = 8;
const WALL = 0.3;
const SIDES = [-1, 1] as const;
export const DESKS: readonly Vec[] = Array.from({ length: ROWS }, (_, row) => SIDES.flatMap((side) => COLUMNS.map((across): Vec => [side * across, 0, BESIDE_YOURS[2] + row * 2.7]))).flat();
export const CEILING_LAMPS: readonly Vec[] = [-11.6, -4, 4, 11].flatMap((out) => [-10, 0, 10].map((across): Vec => [across, ROOM.height, out]));

const block = (x0: number, x1: number, z0: number, z1: number, top: number = ROOM.height): Block => ({ from: [x0, 0, z0], to: [x1, top, z1] });
const around = ([across, , out]: Vec, halfWidth: number, near: number, far: number, top: number): Block => block(across - halfWidth, across + halfWidth, out - far, out + near, top);

const { halfWidth, front, back } = ROOM;
export const WALLS: readonly Block[] = [
  block(-halfWidth, halfWidth, front - WALL, front),
  block(-halfWidth, halfWidth, back, back + WALL),
  block(halfWidth, halfWidth + WALL, front, back),
  block(-halfWidth - WALL, -halfWidth, front, LIFT.out - LIFT.halfWidth),
  block(-halfWidth - WALL, -halfWidth, LIFT.out + LIFT.halfWidth, back),
  block(-halfWidth - LIFT.depth - WALL, -halfWidth - LIFT.depth, LIFT.out - LIFT.halfWidth, LIFT.out + LIFT.halfWidth),
  ...SIDES.map((side) => LIFT.out + side * (LIFT.halfWidth + WALL / 2)).map((middle) => block(-halfWidth - LIFT.depth, -halfWidth, middle - WALL / 2, middle + WALL / 2)),
  block(-CONSOLE.halfWidth, CONSOLE.halfWidth, front, CONSOLE.out + CONSOLE.deep / 2),
  ...DESKS.map((at) => around(at, 0.54, 0.35, 0.8, 1.2)),
  around(BEHIND_YOU, 0.54, 0.35, 0.8, 1.2),
  around(URN, 0.5, 0.4, 0.4, 1.5),
];
export const LIFT_DOOR = block(-halfWidth - WALL, -halfWidth, LIFT.out - LIFT.halfWidth, LIFT.out + LIFT.halfWidth);
export const FLOORS: Setting["floors"] = [flat({ x0: -halfWidth - LIFT.depth, x1: halfWidth, z0: front, z1: back }, 0)];
export const isInTheLift = ([across]: Vec): boolean => across < -halfWidth - 0.7;
