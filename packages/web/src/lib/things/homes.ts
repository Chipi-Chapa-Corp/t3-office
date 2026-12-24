import type { Collider, ThingSpot } from "@t3-office/protocol";
import type { Placement } from "../world/plan.ts";
import { paintOf, specOf } from "./catalog.ts";
import { collideThing, restOn } from "./spots.ts";
import type { ThingHome, ThingSpec } from "./thing.ts";

const restAtHome = ({ rests, hung }: ThingSpec) => hung ?? rests.put;

export function homeSpot({ id, x, y, z, rotY, pitch = 0 }: ThingHome): ThingSpot {
  return restOn(restAtHome(specOf(id)!), { x, y, z, yaw: rotY, pitch });
}

export function placeHome({ id, ...at }: ThingHome): Placement {
  const spec = specOf(id)!;
  const { lift, roll } = restAtHome(spec);
  return { ...at, asset: spec.model, y: at.y + lift, roll, scale: 1, tint: paintOf(id, spec) };
}

export function collideHomes(homes: readonly ThingHome[]): Collider[] {
  return homes.flatMap((home) => {
    const { model, isSolid } = specOf(home.id)!;
    return isSolid ? collideThing(model, homeSpot(home)) : [];
  });
}
