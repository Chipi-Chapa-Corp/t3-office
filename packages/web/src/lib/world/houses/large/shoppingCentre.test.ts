import { expect, it } from "vitest";
import { RUN } from "../../../venues/mall/ballRun.ts";
import { DECK, ENTRANCE, MALL, SIDE_DOOR, VAULT, WELL } from "../../../venues/mall/mallPlan.ts";
import type { Building } from "../../plan.ts";
import { glazeShoppingCentre, raiseShoppingCentre } from "./shoppingCentre.ts";
import { lookAt, range } from "./testing/lookAt.ts";

const CENTRE: Building = { kind: "shopping_centre", x: 0, z: 0, rotY: 0, w: MALL.w, d: MALL.d, floors: 3, seed: 7, color: 0xe6d3b0, wall: "stucco", style: "boulevard", roof: "flat", sign: -1, address: null };
const HALF = MALL.w / 2;
const OUTSIDE = 6;
const shell = lookAt(CENTRE, raiseShoppingCentre);
const fromAfar = lookAt(CENTRE, raiseShoppingCentre, glazeShoppingCentre);

it("leaves both doors of the plan open to walk through", () => {
  for (const y of range(0.1, 2.4, 0.46)) {
    for (const x of range(ENTRANCE.x0 + 0.05, ENTRANCE.x1 - 0.05, 0.39)) expect(shell([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
    for (const z of range(SIDE_DOOR.z0 + 0.05, SIDE_DOOR.z1 - 0.05, 0.29)) expect(shell([-HALF - OUTSIDE, y, z], [1, 0, 0]), `${z} ${y}`).toBeGreaterThan(OUTSIDE + 3);
  }
});

it("opens the whole vault to the street as one arch, and shows a hall in it from afar", () => {
  for (const x of range(0.21 - WELL.x1, WELL.x1 - 0.2, 0.61)) {
    const top = VAULT.spring + (VAULT.ridge - VAULT.spring) * Math.sqrt(1 - (x / WELL.x1) ** 2);
    for (const y of range(ENTRANCE.h + 2.4, top - 0.2, 0.67)) expect(shell([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
    for (const y of range(0.13, top - 0.2, 0.67)) expect(fromAfar([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeLessThan(OUTSIDE - WELL.z0 + 0.5);
  }
});

it("lets the street see the tree in the hall and the ball machine behind it", () => {
  const seen = range(5.7, 7.8, 0.13).flatMap((y) => range(0.21 - WELL.x1, WELL.x1 - 0.2, 0.17).map((x) => fromAfar([x, y, OUTSIDE], [0, 0, -1]) - OUTSIDE));
  expect(seen.filter((deep) => deep > 4 && deep < 9).length).toBeGreaterThan(30);
  expect(seen.filter((deep) => Math.abs(deep + RUN.z) < RUN.reach + 0.2).length).toBeGreaterThan(20);
});

const HEIGHTS = range(0.13, DECK + 1, 0.83);
const SIDES: readonly (readonly [name: string, spots: readonly number[], hit: (at: number, y: number) => number])[] = [
  ["front", range(0.17 - HALF, HALF - 0.1, 0.71).filter((x) => Math.abs(x) > WELL.x1), (x, y) => fromAfar([x, y, OUTSIDE], [0, 0, -1])],
  ["back", range(0.17 - HALF, HALF - 0.1, 0.71), (x, y) => fromAfar([x, y, -MALL.d - OUTSIDE], [0, 0, 1])],
  ["right", range(0.17 - MALL.d, -0.1, 0.71), (z, y) => fromAfar([HALF + OUTSIDE, y, z], [-1, 0, 0])],
  ["left", range(0.17 - MALL.d, -0.1, 0.71), (z, y) => fromAfar([-HALF - OUTSIDE, y, z], [1, 0, 0])],
];

it.each(SIDES)("has no gap in its wall: %s", (_name, spots, hit) => {
  const gaps = HEIGHTS.flatMap((y) => spots.filter((at) => hit(at, y) > OUTSIDE + 0.5).map((at) => [at, y]));
  expect(gaps).toEqual([]);
});

it("has no gap in its roof", () => {
  const above = VAULT.ridge + 9;
  const gaps = range(0.31 - HALF, HALF - 0.2, 1.33).flatMap((x) => range(0.33 - MALL.d, -0.3, 1.21).filter((z) => fromAfar([x, above, z], [0, -1, 0]) > above - DECK + 0.1).map((z) => [x, z]));
  expect(gaps).toEqual([]);
});

it("lets people inside look out of the shop windows, through a wall that has an inner side", () => {
  const isOpen = range(7.7, HALF - 0.4, 0.25).map((x) => shell([x, 1.6, -3], [0, 0, 1]) > 4);
  expect(isOpen.filter(Boolean).length / isOpen.length).toBeGreaterThan(0.6);
  expect(isOpen.filter((open) => !open).length).toBeGreaterThan(3);
});
