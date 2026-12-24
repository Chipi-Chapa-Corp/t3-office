import { expect, it } from "vitest";
import type { KitBatch } from "../world/kitBatch.ts";
import type { Placement } from "../world/plan.ts";
import { Fireflies } from "./fireflies.ts";

const GARDEN = { x0: 0, x1: 40, z0: 0, z1: 40 };
const GRASS = [{ x: 8, z: 9, r: 2 }, { x: 30, z: 22, r: 3 }];
const [HERE, FAR_AWAY] = [{ x: 20, z: 20 }, { x: 200, z: 20 }];

it("come out over the tall grass at night, and cost nothing by day or out of sight", () => {
  const flies = new Fireflies(GARDEN, GRASS, 0);
  const shown = new Set<number>();
  let calls = 0;
  const kit = {
    setVisible: (index: number, isVisible: boolean) => {
      calls += 1;
      if (isVisible) shown.add(index);
      else shown.delete(index);
    },
    move: (_: number, { x, y, z }: Placement) => {
      calls += 1;
      expect(Math.min(...GRASS.map((grass) => Math.hypot(x - grass.x, z - grass.z) - grass.r))).toBeLessThan(0.3);
      expect(y).toBeGreaterThan(0.2);
      expect(y).toBeLessThan(1.4);
    },
  };
  flies.attach(kit as unknown as KitBatch, 100);
  const look = (night: number, from: typeof HERE) => {
    calls = 0;
    flies.live(night, from);
    return shown.size;
  };
  expect(look(0, HERE)).toBe(0);
  expect(look(1, HERE)).toBe(flies.placements.length);
  expect(Math.min(...shown)).toBe(100);
  expect(look(0.65, HERE)).toBeLessThan(flies.placements.length);
  for (const [night, from] of [[0, HERE], [1, FAR_AWAY]] as const) {
    look(1, HERE);
    expect(look(night, from)).toBe(0);
    look(night, from);
    expect(calls).toBe(0);
  }
});
