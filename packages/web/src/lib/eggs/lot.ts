import { type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import { ColliderField } from "../colliderField.ts";
import { isPointInsideBuilding, resolveCircleCollisions } from "../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import { inQuad } from "../world/plan.ts";
import type { Lot } from "./egg.ts";

const TOUCHES = 0.5;

export function surveyLot({ town, shops, plan, sampleGroundY }: Pick<Neighbourhood, "town" | "shops" | "plan"> & { sampleGroundY(x: number, z: number): number }, layout: OfficeLayout): Lot {
  const solids = new ColliderField(town.colliders);
  const placements = [...town.placements, ...shops.fittings.flat().map(({ placement }) => placement)];
  return {
    find: (asset) => placements.find((each) => each.asset === asset),
    all: (asset) => placements.filter((each) => each.asset === asset),
    isFree: (x, z) => {
      const [atX, atY] = [x / WORLD_SCALE, z / WORLD_SCALE];
      if (!inQuad(plan.walkable, x, z) || isPointInsideBuilding(atX, atY, layout, 0)) return false;
      const free = resolveCircleCollisions(atX, atY, PLAYER_COLLISION_RADIUS, solids.around(atX, atY));
      return Math.hypot(free.x - atX, free.y - atY) < TOUCHES;
    },
    groundAt: sampleGroundY,
  };
}
