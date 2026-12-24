import { expect, it } from "vitest";
import { BACK_DOOR, FRONT_DOOR, FREE_WALL, INSIDE, MARKET, NAVE, SIDE_DOOR, STAIR } from "../../../venues/market_hall/marketPlan.ts";
import type { Building } from "../../plan.ts";
import { glazeMarketHall, raiseMarketHall } from "./marketHall.ts";
import { lookAt, range } from "./testing/lookAt.ts";

const HALL: Building = { kind: "market_hall", x: 0, z: 0, rotY: 0, w: MARKET.w, d: MARKET.d, floors: 2, seed: 9, color: 0xa8674f, wall: "brick", style: "loft", roof: "flat", sign: -1 };
const HALF = MARKET.w / 2;
const OUTSIDE = 6;
const shell = lookAt(HALL, raiseMarketHall);
const fromAfar = lookAt(HALL, raiseMarketHall, glazeMarketHall);

it("can be walked through by all three doors", () => {
  for (const y of range(0.1, 2.2, 0.52)) {
    for (const x of range(FRONT_DOOR.x0 + 0.05, FRONT_DOOR.x1 - 0.05, 0.42)) expect(shell([x, y, OUTSIDE], [0, 0, -1]), `front ${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
    for (const x of range(BACK_DOOR.x0 + 0.05, BACK_DOOR.x1 - 0.05, 0.42)) expect(shell([x, y, -MARKET.d - OUTSIDE], [0, 0, 1]), `back ${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
    for (const z of range(SIDE_DOOR.z0 + 0.05, SIDE_DOOR.z1 - 0.05, 0.42)) expect(shell([HALF + OUTSIDE, y, z], [-1, 0, 0]), `side ${z} ${y}`).toBeGreaterThan(OUTSIDE + 3);
  }
});

const SIDES: readonly (readonly [name: string, spots: readonly number[], hit: (at: number, y: number) => number])[] = [
  ["front", range(0.17 - HALF, HALF - 0.1, 0.71), (x, y) => fromAfar([x, y, OUTSIDE], [0, 0, -1])],
  ["back", range(0.17 - HALF, HALF - 0.1, 0.71), (x, y) => fromAfar([x, y, -MARKET.d - OUTSIDE], [0, 0, 1])],
  ["right", range(0.17 - MARKET.d, -0.1, 0.83), (z, y) => fromAfar([HALF + OUTSIDE, y, z], [-1, 0, 0])],
  ["left", range(0.17 - MARKET.d, -0.1, 0.83), (z, y) => fromAfar([-HALF - OUTSIDE, y, z], [1, 0, 0])],
];

it.each(SIDES)("has no gap in its wall: %s", (_name, spots, hit) => {
  expect(range(0.13, 7.3, 0.71).flatMap((y) => spots.filter((at) => hit(at, y) > OUTSIDE + 0.5).map((at) => [at, y]))).toEqual([]);
});

it("has no gap in its roofs, nor in the wall between the high and the low ones", () => {
  const above = NAVE.ridge + 9;
  expect(range(0.31 - HALF, HALF - 0.2, 0.93).flatMap((x) => range(0.33 - MARKET.d, -0.3, 1.71).filter((z) => fromAfar([x, above, z], [0, -1, 0]) > above - 5).map((z) => [x, z]))).toEqual([]);
  for (const y of range(7.5, NAVE.eaves - 0.1, 0.4)) for (const z of range(0.5 - MARKET.d, -0.5, 1.7)) for (const side of [-1, 1]) expect(fromAfar([side * (HALF + OUTSIDE), y, z], [-side, 0, 0]), `${z} ${y}`).toBeLessThan(OUTSIDE + HALF - NAVE.half + 0.1);
});

it("keeps the outer walls free for the stalls, and dark above the stair", () => {
  const seesOut = (y: number, z: number, side: number) => shell([side * (INSIDE.x1 - 2), y, z], [side, 0, 0]) > 2.5;
  const alongWall = range(INSIDE.z0 + 0.2, INSIDE.z1 - 0.2, 0.37).filter((z) => z < SIDE_DOOR.z0 - 0.1 || z > SIDE_DOOR.z1 + 0.1);
  for (const side of [-1, 1]) expect(alongWall.filter((z) => seesOut(FREE_WALL - 0.4, z, side))).toEqual([]);
  expect(alongWall.filter((z) => seesOut(3.4, z, 1)).length).toBeGreaterThan(10);
  const upstairs = alongWall.filter((z) => seesOut(4.7, z, -1));
  expect(upstairs.length).toBeGreaterThan(10);
  expect(upstairs.filter((z) => z < STAIR.z1)).toEqual([]);
});
