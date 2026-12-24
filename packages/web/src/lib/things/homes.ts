import type { Collider, ThingSpot } from "@t3-office/protocol";
import type { Placement } from "../world/plan.ts";
import { paintOf, specOf } from "./catalog.ts";
import { collideThing, restOn } from "./spots.ts";
import type { ThingHome } from "./thing.ts";

export function homeSpot({ id, x, y, z, rotY }: ThingHome): ThingSpot {
  return restOn(specOf(id)!.rests.put, { x, y, z, yaw: rotY, pitch: 0 });
}

export function placeHome({ id, ...at }: ThingHome): Placement {
  const spec = specOf(id)!;
  return { ...at, asset: spec.model, y: at.y + spec.rests.put.lift, roll: spec.rests.put.roll, scale: 1, tint: paintOf(id, spec) };
}

export function collideHomes(homes: readonly ThingHome[]): Collider[] {
  return homes.flatMap((home) => {
    const { model, isSolid } = specOf(home.id)!;
    return isSolid ? collideThing(model, homeSpot(home)) : [];
  });
}
