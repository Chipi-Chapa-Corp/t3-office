import { type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import { toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { ThingHome } from "./thing.ts";

interface Place {
  readonly kind: string;
  readonly at: Vec;
  readonly rotY: number;
  readonly pitch?: number;
}

export const RACK = { shelf: 0.62, sill: 0.1, hook: 0.98 } as const;

export const PLACES: Readonly<Partial<Record<PlacedFurniture["kind"], readonly Place[]>>> = {
  ride_rack: [
    { kind: "rollerblades", at: [-0.45, RACK.shelf, 0.02], rotY: 0.32 },
    { kind: "skateboard", at: [0, RACK.sill + 0.45, -0.04], rotY: 0, pitch: -1.5 },
    { kind: "scooter", at: [0.45, RACK.sill, 0.03], rotY: 0.25 },
  ],
};

export function stockRacks(furniture: readonly PlacedFurniture[], floorAt: (item: PlacedFurniture) => number): ThingHome[] {
  return furniture.flatMap((item) => {
    const footing = { x: item.x * WORLD_SCALE, z: item.y * WORLD_SCALE, rotY: item.rotation };
    return (PLACES[item.kind] ?? []).map(({ kind, at: [side, up, ahead], rotY, ...pose }, i) => ({
      id: `${kind}:${item.id}-${i + 1}`,
      ...toWorldSpot(footing, side, ahead),
      y: floorAt(item) + up,
      rotY: item.rotation + rotY,
      ...pose,
    }));
  });
}
