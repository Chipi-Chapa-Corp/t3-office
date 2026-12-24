import type { Placement } from "../world/plan.ts";
import type { Canopy } from "./rainfall.ts";

const STALL = { radius: 1.4, rim: 1.8 } as const;
const ROOFS: Readonly<Record<string, Pick<Canopy, "radius" | "rim">>> = {
  parasol: { radius: 1.44, rim: 2.05 },
  bus_stop: { radius: 1.6, rim: 2.4 },
  bandstand: { radius: 2.76, rim: 2.7 },
  stall_fruit: STALL,
  stall_craft: STALL,
  stall_flowers: STALL,
  stall_bread: STALL,
};

export function canopiesOf(placements: readonly Placement[]): Canopy[] {
  return placements.flatMap(({ asset, x, y, z }) => {
    const roof = ROOFS[asset];
    return roof ? [{ x, z, radius: roof.radius, rim: y + roof.rim, floor: y }] : [];
  });
}
