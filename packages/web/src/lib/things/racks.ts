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

export const RACK = {
  sill: 0.16,
  board: { x: -0.5, y: 0.61 },
  shelf: { x: -0.07, y: 0.68, z: -0.07, turn: 0.5 },
  scooter: { x: 0.18, z: 0.045 },
} as const;

export const PLACES: Readonly<Partial<Record<PlacedFurniture["kind"], readonly Place[]>>> = {
  ride_rack: [
    { kind: "skateboard", at: [RACK.board.x, RACK.board.y, -0.06], rotY: 0, pitch: -1.5 },
    { kind: "rollerblades", at: [RACK.shelf.x, RACK.shelf.y, RACK.shelf.z], rotY: RACK.shelf.turn },
    { kind: "scooter", at: [RACK.scooter.x, RACK.sill, RACK.scooter.z], rotY: Math.PI / 2 },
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
