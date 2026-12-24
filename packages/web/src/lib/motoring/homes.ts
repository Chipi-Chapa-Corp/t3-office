import { createCollider, WORLD_SCALE } from "@t3-office/protocol";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import { blockOf, findBumps } from "./bump.ts";
import { type ModelName, type MotorHome, MODELS } from "./models.ts";

const PARKED: readonly { readonly name: string; readonly model: ModelName }[] = [
  { name: "spider-1", model: "spider" },
  { name: "riviera-1", model: "riviera" },
  { name: "woody-1", model: "woody" },
  { name: "pickup-1", model: "pickup" },
  { name: "scooter-1", model: "scooter" },
];
const FROM_KERB = 0.92;
const STARTS_AT = 9;
const STRIDE = 0.5;
const ROOM = 0.3;
const ROOM_TO_LEAVE = 7;
const SEARCHED = 90;

export function parkMotors({ plan, colliders }: Neighbourhood): readonly MotorHome[] {
  const { garden } = plan;
  const z = garden.z1 + FROM_KERB;
  let x = garden.x0 + STARTS_AT;
  return PARKED.map(({ name, model }, i) => {
    const { paints, handling: { halfLength, halfWidth } } = MODELS[model];
    const isFree = (at: number) => {
      const bay = blockOf(createCollider(at / WORLD_SCALE, z / WORLD_SCALE, halfWidth / WORLD_SCALE, (halfLength + ROOM) / WORLD_SCALE, 1, Math.PI / 2));
      return colliders.every((solid) => findBumps(bay, blockOf(solid)).length === 0);
    };
    for (const end = x + SEARCHED; x < end && !isFree(x); ) x += STRIDE;
    const home = { id: `motor:${name}`, model, x, z, yaw: Math.PI / 2, paint: paints[i % paints.length]! };
    x += halfLength * 2 + ROOM_TO_LEAVE;
    return home;
  });
}
