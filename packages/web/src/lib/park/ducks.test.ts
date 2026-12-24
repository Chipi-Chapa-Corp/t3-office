import { describe, expect, it } from "vitest";
import { POND } from "../world/parkLayout.ts";
import { DuckFlock } from "./ducks.ts";

const POND_AT = { x: 10, z: 20 };
const ANGLES = Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI);

describe("ducks", () => {
  const swim = (seconds: number, food: { x: number; z: number } | null, watch: (flock: DuckFlock) => void = () => undefined) => {
    const flock = new DuckFlock(POND_AT, 4, 1_000);
    for (let i = 0; i < seconds * 30; i += 1) {
      flock.step(1 / 30, 1_000 + i / 30, food);
      watch(flock);
    }
    return flock;
  };

  it("stay on the water and never swim through each other", () => {
    swim(120, null, ({ ducks }) => {
      for (const [i, { x, z }] of ducks.entries()) {
        expect(Math.hypot((x - POND_AT.x) / POND.halfLength, (z - POND_AT.z) / POND.halfWidth)).toBeLessThan(0.9);
        for (const other of ducks.slice(0, i)) expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThan(0.35);
      }
    });
  });

  it("come for the crumbs, also when they land past the bank", () => {
    for (const angle of ANGLES) {
      const food = { x: POND_AT.x + Math.cos(angle) * 4, z: POND_AT.z + Math.sin(angle) * 4 };
      const { ducks } = swim(5, food);
      const before = new DuckFlock(POND_AT, 4, 1_000).ducks;
      const nearest = (flock: typeof ducks) => Math.min(...flock.map(({ x, z }) => Math.hypot(x - food.x, z - food.z)));
      expect(nearest(ducks)).toBeLessThan(2.6);
      expect(nearest(ducks)).toBeLessThanOrEqual(nearest(before) + 0.05);
    }
  });
});
