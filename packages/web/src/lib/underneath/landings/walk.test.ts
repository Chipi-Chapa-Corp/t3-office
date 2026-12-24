import { ELSEWHERE_X, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { collideBlock, STANCE } from "../../elsewhere/livingElsewhere.ts";
import { ColliderField } from "../../colliderField.ts";
import { resolveCircleCollisions } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { Floors, type Foothold } from "../../world/floors.ts";
import type { Setting } from "../../elsewhere/elsewhere.ts";
import place from "./place.ts";
import { STOREY } from "./sizes.ts";

const setting: Setting = place.furnish();
const floors = new Floors([], () => 0);
floors.stand({ ...STANCE, pits: [{ x0: -400, x1: 400, z0: -400, z1: 400 }], pieces: setting.floors });
const solids = new ColliderField(setting.walls.map(collideBlock));

function walk(from: Foothold, towards: number, metres: number): Foothold & { readonly y: number } {
  let at = from;
  for (let gone = 0; gone < metres; gone += 0.05) {
    const [x, z] = [at.x / WORLD_SCALE, (at.z + towards * 0.05) / WORLD_SCALE];
    const free = resolveCircleCollisions(x, z, PLAYER_COLLISION_RADIUS, solids.around(x, z), floors.riseOf(at, 0));
    at = floors.walk(at, { x: free.x * WORLD_SCALE, z: free.y * WORLD_SCALE }, 0);
  }
  return { ...at, y: floors.levelOf(at, 0) };
}

describe("walking through the cellar", () => {
  it("lies far from the town", () => {
    expect(STANCE.x).toBe(ELSEWHERE_X * WORLD_SCALE);
  });

  it("leads down to the next cellar and up to the one before, always exactly one storey apart", () => {
    const middle = { x: STANCE.x + 1, z: STANCE.z, floor: 1 };
    const doorway = { ...middle, x: STANCE.x };
    const below = walk(doorway, -1, STOREY.out);
    expect(below.y).toBeCloseTo(-STOREY.down, 2);
    expect(below.z).toBeLessThan(STANCE.z - STOREY.out + 1);
    const above = walk(doorway, 1, STOREY.out);
    expect(above.y).toBeCloseTo(STOREY.down, 2);
  });

  it("has no way through the wall beside the stairs", () => {
    const beside = walk({ x: STANCE.x + 2, z: STANCE.z, floor: 1 }, -1, 8);
    expect(beside.y).toBe(0);
    expect(beside.z).toBeGreaterThan(STANCE.z - 2.6);
  });
});
