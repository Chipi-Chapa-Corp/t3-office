import { WORLD_SCALE } from "@t3-office/protocol";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import { type Block, blockAt, blockOf, findBumps } from "./bump.ts";
import type { Handling } from "./chassis.ts";
import { type ModelName, type MotorHome, MODELS } from "./models.ts";

const PARKED: readonly { readonly name: string; readonly model: ModelName }[] = [
  { name: "spider-1", model: "spider" },
  { name: "riviera-1", model: "riviera" },
  { name: "woody-1", model: "woody" },
  { name: "pickup-1", model: "pickup" },
  { name: "scooter-1", model: "scooter" },
];
const ALONG_THE_STREET = Math.PI / 2;
const FROM_KERB = 0.6;
const STRIP = 6;
const STARTS_AT = 9;
const STRIDE = 0.5;
const ROOM = 0.12;
const ROOM_TO_LEAVE = 7;
const SEARCHED = 90;
const WAY_OUT = { length: 7, radius: 5, steepest: 0.75 } as const;

function* wayOut(x: number, z: number, { halfWidth, halfLength, wheelBase }: Handling): Generator<Block> {
  let [rearX, rearZ] = [x - wheelBase / 2, z];
  for (let gone = 0; gone < WAY_OUT.length; gone += STRIDE) {
    const yaw = ALONG_THE_STREET - Math.min(gone / WAY_OUT.radius, WAY_OUT.steepest);
    const [aheadX, aheadZ] = [Math.sin(yaw), Math.cos(yaw)];
    yield blockAt(rearX + (aheadX * wheelBase) / 2, rearZ + (aheadZ * wheelBase) / 2, yaw, halfWidth + ROOM, halfLength + ROOM, 0);
    rearX += aheadX * STRIDE;
    rearZ += aheadZ * STRIDE;
  }
}

export function parkMotors({ plan, colliders }: Pick<Neighbourhood, "plan" | "colliders">): readonly MotorHome[] {
  const { garden } = plan;
  const z = garden.z1 + FROM_KERB;
  const posts = colliders.filter(({ y }) => Math.abs(y * WORLD_SCALE - z) < STRIP).map(blockOf);
  let x = garden.x0 + STARTS_AT;
  return PARKED.map(({ name, model }, i) => {
    const { paints, handling } = MODELS[model];
    const canLeave = (at: number) => [...wayOut(at, z, handling)].every((bay) => posts.every((post) => findBumps(bay, post).length === 0));
    for (const end = x + SEARCHED; x < end && !canLeave(x); ) x += STRIDE;
    const home = { id: `motor:${name}`, model, x, z, yaw: ALONG_THE_STREET, paint: paints[i % paints.length]! };
    x += handling.halfLength * 2 + ROOM_TO_LEAVE;
    return home;
  });
}
