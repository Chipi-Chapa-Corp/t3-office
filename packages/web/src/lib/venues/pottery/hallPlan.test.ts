import { describe, expect, it } from "vitest";
import { STEP_UP_HEIGHT } from "../../collisions.ts";
import { Floors, type Foothold } from "../../world/floors.ts";
import { POTTERY_HALL } from "./hallPlan.ts";
import { DOOR, PLATFORM, SHOP_ROOM, WHEELS } from "./sizes.ts";

const floors = new Floors([POTTERY_HALL.floors({ x: 0, y: 0, z: 0, rotY: 0 }, { read: () => null })], () => 0);

function walk(from: Foothold, ...spots: readonly (readonly [number, number])[]): Foothold {
  return spots.reduce((at, [x, z]) => floors.walk(at, { x, z }, 0), from);
}

describe("the floor of the pottery", () => {
  const door = walk({ x: DOOR.x, z: 0.6, floor: 0 }, [DOOR.x, SHOP_ROOM.front - 1]);
  const [wheel] = WHEELS as [(typeof WHEELS)[number]];
  const behind = PLATFORM.out - PLATFORM.depth / 2 - 1;

  it("lets people in from the street on the level", () => {
    expect(door.z).toBeCloseTo(SHOP_ROOM.front - 1);
    expect(floors.levelOf(door, 0)).toBe(0);
  });

  it("takes them up to the wheels over the step", () => {
    const up = walk(door, [DOOR.x, behind], [-1.3, behind], [-1.3, -2.4], [wheel[0], -2.4]);
    expect(up.x).toBeCloseTo(wheel[0]);
    expect(floors.levelOf(up, 0)).toBeCloseTo(PLATFORM.height);
    expect(PLATFORM.height / 2, "a higher step is an obstacle").toBeLessThan(STEP_UP_HEIGHT);
  });

  it("does not let them walk through the edge of the platform", () => {
    const stopped = walk(door, [wheel[0], door.z]);
    expect(stopped.x).toBeGreaterThan(PLATFORM.width - SHOP_ROOM.halfWidth);
    expect(floors.levelOf(stopped, 0)).toBe(0);
  });
});
