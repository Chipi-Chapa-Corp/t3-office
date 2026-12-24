import type { Block, Setting } from "../../elsewhere/elsewhere.ts";
import { flat, slope } from "../../world/floors.ts";
import type { Vec } from "../../world/sculptor.ts";

export const HALL = { halfWidth: 30, height: 80, floor: -14, far: -96 } as const;
export const GALLERY = { halfWidth: 7, depth: 6 } as const;
export const STAIR = { halfWidth: 2, foot: -30, steps: 70 } as const;
export const DAIS = { halfWidth: 8, foot: -89, top: -91, rise: 1.2, steps: 6 } as const;
export const PEDAL = { out: -93.4, halfWidth: 0.8, halfDepth: 0.65, across: [-4.5, -1.6, 1.6, 4.5] } as const;
export const DOOR = { halfWidth: 0.9, height: 2.4, depth: 4 } as const;
export const THROUGH_THE_DOOR = HALL.far - 3;
export const RAIL = 1.05;
export const PEW = { apart: 2, deep: 1.9, aisle: 3.2, columns: 8 } as const;
export const SIDE_AISLE = 20.6;
export const BAY = 16;
export const TUBE = { length: 32, across: [-15, -9, 9, 15], up: 11 } as const;
export const HOOKS: readonly Vec[] = Array.from({ length: 6 }, (_, i): Vec => [-5.8 + i * 0.64, 0, -0.17]);
export const MUSIC_STAND: Vec = [-3.05, HALL.floor + DAIS.rise, -94.7];
export const CONSOLE: Vec = [3.05, HALL.floor + DAIS.rise, -94.55];
export const CASE = { halfWidth: 15, deep: 4, high: 5.4 } as const;
export const CASE_BAYS = { count: 6, wide: (CASE.halfWidth - DOOR.halfWidth - 0.5) / 6, up: [0.5, 2.98], high: 2.36 } as const;
export const STAIR_FLIGHTS = 7;
export const VOICES_OUT = HALL.far + 0.95;
export const WINDOW = { radius: 17, up: 17, out: HALL.far - DOOR.depth - 0.2 } as const;
export const AISLE = { wide: 3.6, bays: 4, long: (DAIS.foot - STAIR.foot) / -4 } as const;
export const LAMPS = [{ name: "foot", out: -31.6 }, { name: "first", out: -52.2 }, { name: "second", out: -71.7 }] as const;
export type Lamp = (typeof LAMPS)[number]["name"];

const WALL = 0.4;
const COLUMN = 1.65;
const RAIL_SEGMENTS = 12;
const PEWS = [{ from: -34, rows: 9 }, { from: -55.5, rows: 8 }, { from: -75, rows: 7 }] as const;
const MIRRORED = [-1, 1] as const;

export const DESKS: readonly Vec[] = PEWS.flatMap(({ from, rows }) =>
  Array.from({ length: rows }, (_, row) => MIRRORED.flatMap((side) => Array.from({ length: PEW.columns }, (_, column): Vec => [side * (PEW.aisle + (column + 0.5) * PEW.apart), HALL.floor, from - row * PEW.deep]))).flat(),
);
export const WITHOUT_A_DESK: Vec = [22.4, HALL.floor, PEWS[2].from - 6 * PEW.deep];
export const PILLARS: readonly Vec[] = [-12, -32, -52, -72, -90].flatMap((out) => MIRRORED.map((side): Vec => [side * 25, HALL.floor, out]));

export const block = (x: readonly [number, number], y: readonly [number, number], z: readonly [number, number]): Block => ({ from: [x[0], y[0], z[0]], to: [x[1], y[1], z[1]] });

const GROUND = [HALL.floor, HALL.floor + 4] as const;
const treadAt = (out: number): number => (HALL.floor * (out + GALLERY.depth)) / (STAIR.foot + GALLERY.depth);

const rails = MIRRORED.flatMap((side) =>
  Array.from({ length: RAIL_SEGMENTS }, (_, i) => {
    const [near, far] = [i, i + 1].map((at) => -GALLERY.depth + ((STAIR.foot + GALLERY.depth) * at) / RAIL_SEGMENTS) as [number, number];
    const edge = side * STAIR.halfWidth;
    return block([Math.min(edge, edge + side * WALL), Math.max(edge, edge + side * WALL)], [HALL.floor, treadAt(near) + RAIL], [far, near]);
  }),
);

const pews = PEWS.flatMap(({ from, rows }) =>
  MIRRORED.map((side) => {
    const [near, far] = [side * PEW.aisle, side * (PEW.aisle + PEW.columns * PEW.apart)];
    return block([Math.min(near, far), Math.max(near, far)], [HALL.floor, HALL.floor + 1.3], [from - (rows - 1) * PEW.deep - 0.8, from + 0.4]);
  }),
);

export const WALLS: readonly Block[] = [
  block([-HALL.halfWidth, HALL.halfWidth], [HALL.floor, 4], [0, WALL]),
  ...MIRRORED.map((side) => block(side < 0 ? [-HALL.halfWidth - WALL, -HALL.halfWidth] : [HALL.halfWidth, HALL.halfWidth + WALL], GROUND, [HALL.far, 0])),
  ...MIRRORED.map((side) => block(side < 0 ? [-GALLERY.halfWidth - WALL, -GALLERY.halfWidth] : [GALLERY.halfWidth, GALLERY.halfWidth + WALL], [0, RAIL], [-GALLERY.depth, 0])),
  ...MIRRORED.map((side) => block(side < 0 ? [-GALLERY.halfWidth, -STAIR.halfWidth] : [STAIR.halfWidth, GALLERY.halfWidth], [0, RAIL], [-GALLERY.depth - WALL, -GALLERY.depth])),
  block([MUSIC_STAND[0] - 0.4, MUSIC_STAND[0] + 0.4], [MUSIC_STAND[1], MUSIC_STAND[1] + 1.4], [MUSIC_STAND[2] - 0.25, MUSIC_STAND[2] + 0.25]),
  block([CONSOLE[0] - 0.95, CONSOLE[0] + 0.95], [CONSOLE[1], CONSOLE[1] + 1.4], [CONSOLE[2] - 0.45, CONSOLE[2] + 0.4]),
  ...rails,
  ...pews,
  ...PILLARS.map(([across, , out]) => block([across - COLUMN, across + COLUMN], GROUND, [out - COLUMN, out + COLUMN])),
  ...MIRRORED.map((side) => block(side < 0 ? [-HALL.halfWidth, -DOOR.halfWidth] : [DOOR.halfWidth, HALL.halfWidth], [HALL.floor, HALL.floor + 8], [HALL.far - DOOR.depth, HALL.far])),
  block([-DOOR.halfWidth, DOOR.halfWidth], [HALL.floor, HALL.floor + 8], [HALL.far - DOOR.depth - WALL, HALL.far - DOOR.depth]),
  ...MIRRORED.map((side) => block(side < 0 ? [-DAIS.halfWidth - WALL, -DAIS.halfWidth] : [DAIS.halfWidth, DAIS.halfWidth + WALL], [HALL.floor, HALL.floor + DAIS.rise + RAIL], [HALL.far, DAIS.foot])),
];

export const CLOSED_DOOR = block([-DOOR.halfWidth, DOOR.halfWidth], [HALL.floor, HALL.floor + 5], [HALL.far - WALL, HALL.far]);

export const FLOORS: Setting["floors"] = [
  flat({ x0: -GALLERY.halfWidth, x1: GALLERY.halfWidth, z0: -GALLERY.depth, z1: 0 }, 0),
  { ...slope({ x0: -STAIR.halfWidth, x1: STAIR.halfWidth, z0: STAIR.foot, z1: -GALLERY.depth }, HALL.floor, 0), treads: STAIR.steps },
  flat({ x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: DAIS.foot, z1: 0 }, HALL.floor),
  { ...slope({ x0: -DAIS.halfWidth, x1: DAIS.halfWidth, z0: DAIS.top, z1: DAIS.foot }, HALL.floor + DAIS.rise, HALL.floor), treads: DAIS.steps + 1 },
  flat({ x0: -DAIS.halfWidth, x1: DAIS.halfWidth, z0: HALL.far - DOOR.depth, z1: DAIS.top }, HALL.floor + DAIS.rise),
  ...MIRRORED.map((side) => flat({ x0: side < 0 ? -HALL.halfWidth : DAIS.halfWidth, x1: side < 0 ? -DAIS.halfWidth : HALL.halfWidth, z0: HALL.far, z1: DAIS.foot }, HALL.floor)),
];

export const isInTheHall = ([, up, out]: Vec): boolean => up < HALL.floor + 0.3 && out < STAIR.foot && out > DAIS.foot;

export const pedalUnder = ([across, up, out]: Vec): number =>
  up < HALL.floor + DAIS.rise - 0.1 || Math.abs(out - PEDAL.out) > PEDAL.halfDepth ? -1 : PEDAL.across.findIndex((middle) => Math.abs(across - middle) < PEDAL.halfWidth);
