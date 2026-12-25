import type { Block } from "../../../../elsewhere/elsewhere.ts";
import { flat, type FloorPiece } from "../../../../world/floors.ts";
import type { Vec } from "../../../../world/sculptor.ts";

export const CAR = { half: 3.8, side: 1.2, door: 0.8, sill: 0.9 } as const;
export const PLATFORM = { half: 7, edge: 1.25, back: 7.2 } as const;
export const CAVITY = { left: -5, right: 9.2, high: 11, ground: -0.75 } as const;
export const PANEL = { long: 8, every: 6 } as const;
export const RAIL = { long: 2.1, every: 2 } as const;
export const BRIDGE = { from: 158, to: 186 } as const;
export const VIAL = { long: 4, up: 0.9 } as const;
export const LOOP_STEPS = 8;
export const CITY_LIGHTS = [0xff7ab0, 0x7ad0ff, 0xffd36a, 0x7affb8] as const;

const THIN = 0.1;
const TALL = 3;
const wall = (x0: number, x1: number, z0: number, z1: number): Block => ({ from: [x0, -1, z0], to: [x1, TALL, z1] });

export const WALLS: readonly Block[] = [
  wall(-CAR.half, CAR.half, -CAR.side - THIN, -CAR.side),
  wall(-CAR.half - THIN, -CAR.half, -CAR.side, CAR.side),
  wall(CAR.half - 0.45, CAR.half, -CAR.side, CAR.side),
  wall(-PLATFORM.half, -CAR.door, CAR.side, CAR.side + THIN),
  wall(CAR.door, PLATFORM.half, CAR.side, CAR.side + THIN),
  wall(-PLATFORM.half - THIN, -PLATFORM.half, CAR.side, PLATFORM.back),
  wall(PLATFORM.half, PLATFORM.half + THIN, CAR.side, PLATFORM.back),
  wall(-PLATFORM.half, PLATFORM.half, PLATFORM.back, PLATFORM.back + THIN),
];
const standing = (across: number, out: number, wide: number, deep: number): Block => wall(across - wide / 2, across + wide / 2, out - deep / 2, out + deep / 2);
export const FURNITURE = {
  depot_reel: standing(4.8, 5.8, 1.7, 1.7),
  depot_nook: standing(-1.4, 6.7, 1.7, 0.8),
  home_house: standing(-4.4, 5.7, 3, 2.2),
  home_stove: standing(-1.9, 6.5, 0.8, 0.8),
  home_cushion: standing(4.6, 5.7, 1.9, 1.9),
  sorry_heap: standing(4.6, 5.6, 2.4, 1.9),
  sorry_counter: standing(-3.9, 5.4, 3.2, 1.1),
  someone_lamp: standing(-2.4, 6.2, 0.4, 0.4),
  someone_table: standing(3.6, 6.5, 1.5, 0.2),
} as const satisfies Readonly<Record<string, Block>>;
export const FURNITURE_NAMES = Object.keys(FURNITURE) as (keyof typeof FURNITURE)[];

export const BENCH: Vec = [0.8, 0, 6.1];
export const DOOR: Block = wall(-CAR.door, CAR.door, CAR.side, CAR.side + THIN);

export const FLOORS: readonly FloorPiece[] = [
  flat({ x0: -CAR.half, x1: CAR.half, z0: -CAR.side, z1: PLATFORM.edge }, 0),
  flat({ x0: -PLATFORM.half, x1: PLATFORM.half, z0: PLATFORM.edge, z1: PLATFORM.back }, 0),
];

export const CONTROLLER: Vec = [3.05, 0, -0.42];
export const STOOL: Vec = [2.35, 0, -0.42];
export const GONG: Vec = [3.1, 1.7, 0.78];
export const ROLL: Vec = [3.4, 2.12, 0];
export const ROLL_HANDLE: Vec = [2.75, 1.3, 0.55];
export const TRAY: Vec = [3, 1.02, 0.2];
