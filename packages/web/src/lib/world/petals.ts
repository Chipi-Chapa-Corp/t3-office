import { ROAD_Y } from "./levels.ts";
import type { Placement } from "./plan.ts";

const FURTHEST = 4.4;
const STEP = 0.15;
const FROM_KERB = 0.16;
const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

export function sweepPetals(planted: readonly Placement[], groundAt: (x: number, z: number) => number): Placement[] {
  const cherries = planted.filter(({ asset }) => asset === "cherry");
  const ways = Array.from({ length: Math.floor(FURTHEST / STEP) }, (_, i) => SIDES.map(([dx, dz]) => ({ dx, dz, reach: (i + 1) * STEP }))).flat();
  return cherries.flatMap(({ x, z }): Placement[] => {
    const way = ways.find(({ dx, dz, reach }) => groundAt(x + dx * reach, z + dz * reach) === ROAD_Y);
    if (!way) return [];
    const out = way.reach + FROM_KERB;
    return [{ asset: "petal_drift", x: x + way.dx * out, y: ROAD_Y, z: z + way.dz * out, rotY: way.dx === 0 ? 0 : Math.PI / 2, scale: 1, isShadowless: true }];
  });
}
