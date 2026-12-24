import { expect, it } from "vitest";
import { LARGE_HOUSES } from "../../houseRow.ts";
import type { Quad } from "../../plan.ts";
import { lookAt } from "./testing/lookAt.ts";
import { raiseTownHall } from "./townHall.ts";
import { BALCONY_DOOR, BELFRY, BELL_HATCH, CLOCK_HATCH, DIAL, DOOR, INSIDE, PORTAL, SLAB, STAIRWELL, STOREYS, TOWER, TOWER_DOOR, TOWER_FOOT, TOWN_HALL } from "./townHallPlan.ts";

const seen = lookAt({ ...LARGE_HOUSES.town_hall, x: 0, z: 0, rotY: 0, w: TOWN_HALL.w, d: TOWN_HALL.d, floors: 3, seed: 7, style: "boulevard", roof: "flat", sign: -1, address: null }, raiseTownHall);
const HIPS = 1.1;
const EDGE = 0.2;

const cornersOf = ({ x0, x1, z0, z1 }: Quad) => [[x0 + EDGE, z0 + EDGE], [x1 - EDGE, z0 + EDGE], [x0 + EDGE, z1 - EDGE], [x1 - EDGE, z1 - EDGE]] as const;
const below = ([x, z]: readonly [number, number], y: number) => seen([x, y, z], [0, -1, 0]);

it("lets people in by its three doors and out to the balcony", () => {
  for (const x of [-PORTAL.bay, 0, PORTAL.bay]) for (const aside of [-0.8, 0, 0.8]) expect(seen([PORTAL.x + x + aside * (DOOR.w / 2), STOREYS[0].y + HIPS, 2], [0, 0, -1])).toBeGreaterThan(5);
  for (const aside of [-0.8, 0, 0.8]) for (const y of [0.3, BALCONY_DOOR.h - 0.2]) expect(seen([PORTAL.x + aside * (BALCONY_DOOR.w / 2), STOREYS[1].y + y, -5], [0, 0, 1])).toBeGreaterThan(5.6);
});

it("carries every storey, with one well for the stairs", () => {
  for (const { y } of STOREYS.slice(1)) {
    for (const corner of cornersOf(INSIDE)) expect(below(corner, y + HIPS)).toBeCloseTo(HIPS, 1);
    for (const corner of cornersOf(STAIRWELL)) expect(below(corner, y + HIPS)).toBeGreaterThan(HIPS + 4);
  }
});

it("keeps the tower hollow from the ground to the clock, with a doorway on every storey", () => {
  for (const corner of cornersOf({ x0: TOWER.x - 2, x1: TOWER.x + 2, z0: TOWER.z - 2, z1: TOWER.z + 2 })) expect(below(corner, DIAL.from - SLAB - 0.1)).toBeCloseTo(DIAL.from - SLAB - 0.1 - STOREYS[0].y, 1);
  for (const { y } of STOREYS) {
    for (const aside of [-0.8, 0, 0.8]) expect(seen([TOWER_FOOT.x0 - 2, y + HIPS, TOWER.z + aside * (TOWER_DOOR.w / 2)], [1, 0, 0])).toBeGreaterThan(7);
    expect(seen([TOWER_FOOT.x0 - 2, y + HIPS, TOWER.z + 1], [1, 0, 0])).toBeCloseTo(2, 1);
  }
});

it("lets people climb through the clock room to the bell", () => {
  for (const corner of cornersOf(CLOCK_HATCH)) expect(below(corner, DIAL.from + HIPS)).toBeGreaterThan(10);
  for (const corner of cornersOf(BELL_HATCH)) expect(below(corner, BELFRY.y + HIPS)).toBeGreaterThan(HIPS + 4);
  expect(below([TOWER.x + 1, TOWER.z + 1], BELFRY.y + HIPS)).toBeCloseTo(HIPS, 1);
  expect(below([TOWER.x, TOWER.z], DIAL.from + HIPS)).toBeCloseTo(HIPS, 1);
});
