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

export const RACK = { shelf: 0.56, sill: 0.1, board: { x: 0.02, y: 0.555 }, scooter: { x: 0.45, turn: 0.62 } } as const;

export const PLACES: Readonly<Partial<Record<PlacedFurniture["kind"], readonly Place[]>>> = {
  ride_rack: [
    { kind: "rollerblades", at: [-0.44, RACK.shelf, -0.02], rotY: 1.02 },
    { kind: "skateboard", at: [RACK.board.x, RACK.board.y, -0.06], rotY: 0, pitch: -1.5 },
    { kind: "scooter", at: [RACK.scooter.x, RACK.sill, 0], rotY: RACK.scooter.turn },
  ],
};

export const spareOf = (kind: string, avatarId: string): string => `${kind}:${avatarId.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(-64)}`;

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
