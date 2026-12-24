import type { Footing, Placement } from "../../world/plan.ts";
import { toWorldSpot } from "../../world/plan.ts";
import { GLAZES } from "./glazes.ts";
import { RACK, TUBS } from "./props.ts";

const QUARTER = Math.PI / 2;
export const ROOM = { w: 7.6, d: 9.4, height: 3.6 } as const;
export const PLATFORM = { x0: -3.8, x1: 0.75, front: -0.35, back: -3.05, height: 0.3, steps: 2 } as const;
export const KILN_AT = { x: 0.25, z: -5.75 } as const;
const HALF = ROOM.w / 2;

export interface Post {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
}

export const WHEELS: readonly Post[] = [-2.75, -0.75].map((x) => ({ x, y: PLATFORM.height, z: -1.25, turn: 0 }));
export const SHELF_IN_KILN = [0.42, 0.8, 1.18] as const;

const GLAZE_Z = -5.35;
const RACKS = [-4.05, -5.65, -7.25] as const;
const LAMPS = [[-2.75, -1.35], [-0.75, -1.35], [2.6, -1.7], [2.5, -4.6], [-2.4, -5.3], [-1.9, -8.2], [1.6, -8.2]] as const;

const FIXED: readonly (readonly [asset: string, x: number, z: number, turn?: number, y?: number])[] = [
  ["pottery_kiln", KILN_AT.x, KILN_AT.z],
  ...SHELF_IN_KILN.map((y) => ["pottery_kiln_shelf", KILN_AT.x, KILN_AT.z, 0, y] as const),
  ...WHEELS.map(({ x, z, y }) => ["pottery_wheel", x, z, 0, y] as const),
  ...RACKS.map((z) => ["pottery_rack", HALF - RACK.depth / 2 - 0.02, z, -QUARTER] as const),
  ["pottery_counter", 3.35, -2.35, -QUARTER],
  ["pottery_glaze_bench", -HALF + 0.36, GLAZE_Z, QUARTER],
  ["pottery_tiles", -HALF + 0.04, GLAZE_Z, QUARTER, 1.86],
  ["pottery_sink", -3.2, -9.05],
  ["pottery_wedging_table", -1.35, -8.9],
  ["pottery_moulds", -2.3, -9.1],
  ["pottery_pug_mill", 1.05, -8.95],
  ["pottery_clay_store", 2.75, -8.95],
  ["pottery_aprons", -HALF + 0.03, -7.85, QUARTER],
  ["pottery_wood", 1.95, -6.9, -0.5],
  ["pottery_stool", -2.55, -4.3],
  ["pottery_stool", 1.7, -3.9],
  ...LAMPS.map(([x, z]) => ["pottery_lamp", x, z, 0, ROOM.height] as const),
];

export function furnishPottery(room: Footing & { readonly y: number }): Placement[] {
  return FIXED.map(([asset, x, z, turn = 0, y = 0]) => ({ asset, ...toWorldSpot(room, x, z), y: room.y + y, rotY: room.rotY + turn, scale: 1, isShadowless: asset === "pottery_tiles" || asset === "pottery_lamp" }));
}

export interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function placesOnRacks(): Place[] {
  return RACKS.flatMap((z) => RACK.boards.slice(1).flatMap((y) => [-0.5, -0.17, 0.17, 0.5].map((along) => ({ x: HALF - RACK.depth / 2 - 0.02, y, z: z + along }))));
}

export function tubAt(glaze: number): Place {
  return { x: -HALF + 0.36 + TUBS.ahead, y: TUBS.height, z: GLAZE_Z - (glaze - (GLAZES.length - 1) / 2) * TUBS.across };
}

export function lampsOf(): Place[] {
  return LAMPS.map(([x, z]) => ({ x, y: ROOM.height - 1, z }));
}
