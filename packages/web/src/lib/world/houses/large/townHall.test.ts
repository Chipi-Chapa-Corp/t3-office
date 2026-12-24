import { expect, it } from "vitest";
import { LARGE_HOUSES } from "../../houseRow.ts";
import { glazeTownHall, raiseTownHall } from "./townHall.ts";
import { DOOR, EAVES, PORTAL, STEPS, STOREYS, TOWER, TOWN_HALL } from "./townHallPlan.ts";
import { lookAt, range } from "./testing/lookAt.ts";

const HALF = TOWN_HALL.w / 2;
const OUTSIDE = 8;
const seen = lookAt({ ...LARGE_HOUSES.town_hall, x: 0, z: 0, rotY: 0, w: TOWN_HALL.w, d: TOWN_HALL.d, floors: 3, seed: 7, style: "boulevard", roof: "flat", sign: -1, address: null }, raiseTownHall, glazeTownHall);

const SIDES: readonly (readonly [name: string, spots: readonly number[], hit: (at: number, y: number) => number])[] = [
  ["front", range(0.17 - HALF, HALF - 0.1, 1.07), (x, y) => seen([x, y, OUTSIDE], [0, 0, -1])],
  ["back", range(0.17 - HALF, HALF - 0.1, 1.07), (x, y) => seen([x, y, -TOWN_HALL.d - OUTSIDE], [0, 0, 1])],
  ["right", range(0.17 - TOWN_HALL.d, -0.1, 1.07), (z, y) => seen([HALF + OUTSIDE, y, z], [-1, 0, 0])],
  ["left", range(0.17 - TOWN_HALL.d, -0.1, 1.07), (z, y) => seen([-HALF - OUTSIDE, y, z], [1, 0, 0])],
];

it.each(SIDES)("has no gap in its wall: %s", (_name, spots, hit) => {
  expect(range(0.13, EAVES - 0.2, 0.97).flatMap((y) => spots.filter((at) => hit(at, y) > OUTSIDE + 0.5).map((at) => [at, y]))).toEqual([]);
});

it("has no gap in its roof", () => {
  const above = 60;
  expect(range(0.31 - HALF, HALF - 0.2, 1.31).flatMap((x) => range(0.33 - TOWN_HALL.d, -0.3, 1.27).filter((z) => seen([x, above, z], [0, -1, 0]) > above - EAVES + 0.1).map((z) => [x, z]))).toEqual([]);
});

it("shows a dial to every side of the town and lets the sky through the arches of the bells", () => {
  const { x, z, half, top } = TOWER;
  for (const turn of [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2)) {
    const [out, heading] = [half + OUTSIDE, [-Math.sin(turn), 0, -Math.cos(turn)] as const];
    const from = (y: number, aside: number) => [x + Math.sin(turn) * out + Math.cos(turn) * aside, y, z + Math.cos(turn) * out - Math.sin(turn) * aside] as const;
    expect(seen(from(23.1, 0), heading)).toBeCloseTo(OUTSIDE - 0.16, 1);
    expect(seen(from(top + 1.9, 0.95), heading)).toBeGreaterThan(OUTSIDE * 2);
  }
});

it("has its doors at the head of the steps", () => {
  for (const x of [-PORTAL.bay, 0, PORTAL.bay]) {
    const sill = seen([PORTAL.x + x, STOREYS[0].y + DOOR.h, STEPS.out - 1.5], [0, -1, 0]);
    expect(sill).toBeCloseTo(DOOR.h, 1);
  }
});
