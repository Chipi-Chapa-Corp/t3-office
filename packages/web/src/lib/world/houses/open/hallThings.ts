import type { Quad } from "../../plan.ts";
import { type Stairwell, THICK } from "../housePlan.ts";

interface HallThing {
  readonly asset: "hall_radiator" | "hall_umbrellas";
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly cover: Quad;
  readonly h: number;
}

const HALF_PI = Math.PI / 2;
const RADIATOR = { half: 0.44, deep: 0.2, h: 0.78 } as const;
const STAND = { r: 0.13, h: 0.8 } as const;

export function thingsIn({ x0, x1, z1, entry }: Stairwell): readonly HallThing[] {
  const side = entry.x > (x0 + x1) / 2 ? -1 : 1;
  const wall = side > 0 ? x1 : x0;
  const middle = (z1 - THICK.street) / 2;
  const corner = { x: wall - side * (STAND.r + 0.02), z: -THICK.street - STAND.r - 0.02 };
  return [
    {
      asset: "hall_radiator",
      x: wall,
      z: middle,
      turn: -side * HALF_PI,
      cover: { x0: Math.min(wall, wall - side * RADIATOR.deep), x1: Math.max(wall, wall - side * RADIATOR.deep), z0: middle - RADIATOR.half, z1: middle + RADIATOR.half },
      h: RADIATOR.h,
    },
    { asset: "hall_umbrellas", ...corner, turn: 0, cover: { x0: corner.x - STAND.r, x1: corner.x + STAND.r, z0: corner.z - STAND.r, z1: corner.z + STAND.r }, h: STAND.h },
  ];
}
