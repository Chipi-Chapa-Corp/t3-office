import type { Bench } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { STEP_UP_HEIGHT } from "../../collisions.ts";
import { Floors, type Foothold } from "../../world/floors.ts";
import { POTTERY_HALL } from "./hallPlan.ts";
import { digOldKiln, LIFT } from "../old_kiln/plan.ts";
import { FIRING } from "./making.ts";
import { DOOR, KILN, KILN_AT, PLATFORM, SHOP_ROOM, WHEELS } from "./sizes.ts";

const HERE = { x: 0, y: 0, z: 0, rotY: 0 } as const;
const openFloors = (notes: ReadonlyMap<string, Bench>) => new Floors([POTTERY_HALL.floors(HERE, { read: (note) => notes.get(note) ?? null })], () => 0);
const floors = openFloors(new Map());
const pressed = (note: string, work: string, second: number): [string, Bench] => [note, { id: note, work, by: "ann", at: second * 1000 }];

function walkOn(ground: Floors, clock: number, from: Foothold, ...spots: readonly (readonly [number, number])[]): Foothold {
  return spots.reduce((at, [x, z]) => ground.walk(at, { x, z }, clock), from);
}

const walk = (from: Foothold, ...spots: readonly (readonly [number, number])[]) => walkOn(floors, 0, from, ...spots);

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

  const [across, , out] = KILN_AT;
  const beforeKiln: readonly [number, number] = [across, out + KILN.radius + 0.6];

  it("lets them into the cold kiln, and keeps them out while it burns", () => {
    const inside = walk(door, beforeKiln, [across, out]);
    expect(floors.levelOf(inside, 0)).toBeCloseTo(KILN.floor);
    const burning = openFloors(new Map([pressed("kiln", "fire", 100)]));
    const enter = (clock: number) => walkOn(burning, clock, door, beforeKiln, [across, out]).z;
    expect(enter(100 + FIRING / 2000)).toBeGreaterThan(out + KILN.radius - 0.01);
    expect(enter(100 + FIRING / 1000 + 10)).toBeCloseTo(out);
  });

  it("takes them down with the kiln's floor to the last chamber and back up into the shop, and leaves no hole to fall into", () => {
    const [down, up] = [100, 200];
    const last = digOldKiln(() => 0).chambers.at(-1)!;
    const sunk = openFloors(new Map([pressed("lift", "down", down)]));
    const riding = walk(door, beforeKiln, [across, out]);
    const below = down + LIFT.seconds + 1;
    const deepest = walkOn(sunk, below, riding, [across, last.out[0] + 1]);
    expect(sunk.levelOf(deepest, below)).toBeCloseTo(last.floor);
    const back = walkOn(sunk, below, deepest, [across, out]);
    const raised = openFloors(new Map([pressed("lift", "up", up)]));
    const shop = walkOn(raised, up + LIFT.seconds + 1, back, beforeKiln);
    expect(shop.z).toBeCloseTo(beforeKiln[1]);
    expect(raised.levelOf(shop, up + LIFT.seconds + 1)).toBe(0);
    const atTheHole = walkOn(sunk, below, door, beforeKiln, [across, out]);
    expect(sunk.levelOf(atTheHole, below)).toBeGreaterThanOrEqual(0);
    expect(atTheHole.z).toBeGreaterThan(out + LIFT.half - 0.01);
  });
});
