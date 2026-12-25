import type { Block } from "../../../../elsewhere/elsewhere.ts";
import { flat, type FloorPiece } from "../../../../world/floors.ts";
import type { Quad } from "../../../../world/plan.ts";
import type { Vec } from "../../../../world/sculptor.ts";

export const CELL = 2;
export const FLOOR_BELOW = -7;
export const DECK = { half: 1.8, lip: 0.9, lipDeep: 0.6, deep: 3.2 } as const;
export const RING = { from: 0, to: CELL * 3 } as const;
export const DOOR = { half: 0.9, at: RING.to + DECK.deep, thick: 0.2, high: 2.5 } as const;
export const BARS = { count: 12, deep: 1.1, half: 1.6, from: 12, top: 2.4, tall: 4 } as const;
export const HALL = { half: 5, from: BARS.from + BARS.count * BARS.deep, middle: 32, to: 38, high: 4.2 } as const;
export const STUDIO = { half: 3.2, from: 39.4, to: 45 } as const;

const AROUND = [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2], [-1, 2], [-1, 1], [-1, 0]] as const;
export const STEP_SPOTS: readonly Vec[] = AROUND.map(([column, row]) => [column * CELL, 0, (row + 0.5) * CELL]);
const cellOf = ([x, , z]: Vec): Quad => ({ x0: x - CELL / 2, x1: x + CELL / 2, z0: z - CELL / 2, z1: z + CELL / 2 });
export const STEP_FLOORS: readonly FloorPiece[] = STEP_SPOTS.map((spot) => flat(cellOf(spot), 0));

export const RATE_KNOB: Vec = [1.35, 0, 11.2];
export const PLATE = { reach: 0.62, record: [-3, BARS.top, 28.6], left: [-3, BARS.top, 35], right: [3, BARS.top, 35] } as const satisfies { readonly reach: number } & Readonly<Record<string, number | Vec>>;
export const HER_PLACE: Vec = [0, BARS.top, 43.55];
export const DELAY_KNOB: Vec = [1.55, BARS.top, 42.9];
export const WAY_BACK: Vec = [-1.7, BARS.top + 1, 43.7];

const band = (half: number, from: number, to: number): Quad => ({ x0: -half, x1: half, z0: from, z1: to });
export const FLOORS: readonly FloorPiece[] = [
  flat(band(DECK.half, -DECK.deep, -DECK.lipDeep), 0),
  flat(band(DECK.lip, -DECK.lipDeep, RING.from), 0),
  flat(band(DECK.lip, RING.to, RING.to + DECK.lipDeep), 0),
  flat(band(DECK.half, RING.to + DECK.lipDeep, DOOR.at), 0),
  flat(band(DOOR.half, DOOR.at, BARS.from), 0),
  flat(band(HALL.half, HALL.from, HALL.to), BARS.top),
  flat(band(DOOR.half, HALL.to, STUDIO.from), BARS.top),
  flat(band(STUDIO.half, STUDIO.from, STUDIO.to), BARS.top),
  flat(band(12, -8, HALL.from), FLOOR_BELOW),
];

const wall = (x0: number, x1: number, z0: number, z1: number, foot: number = BARS.top): Block => ({ from: [x0, foot - 0.5, z0], to: [x1, foot + 3, z1] });
const T = DOOR.thick;
const doorway = (half: number, at: number, foot: number): Block[] => [wall(-half, -DOOR.half, at, at + T, foot), wall(DOOR.half, half, at, at + T, foot)];
export const WALLS: readonly Block[] = [
  wall(-DECK.half, DECK.half, -DECK.deep - T, -DECK.deep, 0),
  ...doorway(DECK.half, DOOR.at - T, 0),
  ...doorway(HALL.half, HALL.middle, BARS.top),
  ...doorway(HALL.half, HALL.to - T, BARS.top),
  wall(-HALL.half - T, -HALL.half, HALL.from, HALL.to),
  wall(HALL.half, HALL.half + T, HALL.from, HALL.to),
  ...doorway(STUDIO.half, STUDIO.from, BARS.top),
  wall(-STUDIO.half - T, -STUDIO.half, STUDIO.from, STUDIO.to),
  wall(STUDIO.half, STUDIO.half + T, STUDIO.from, STUDIO.to),
  wall(-STUDIO.half, STUDIO.half, STUDIO.to - 0.8, STUDIO.to),
];
export const GATES = {
  door: wall(-DOOR.half, DOOR.half, DOOR.at - T, DOOR.at, 0),
  shutter: wall(-DOOR.half, DOOR.half, HALL.middle, HALL.middle + T),
  exit: wall(-DOOR.half, DOOR.half, HALL.to - T, HALL.to),
} as const satisfies Readonly<Record<string, Block>>;
