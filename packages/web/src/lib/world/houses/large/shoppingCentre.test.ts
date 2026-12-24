import * as THREE from "three";
import { expect, it } from "vitest";
import { DECK, ENTRANCE, MALL, SIDE_DOOR, VAULT, WELL } from "../../../venues/mall/mallPlan.ts";
import { MASONRY_UNIT, type Point } from "../../masonry.ts";
import type { Building } from "../../plan.ts";
import { Site } from "../../site.ts";
import { glazeFromAfar, raiseShoppingCentre } from "./shoppingCentre.ts";

const CENTRE: Building = { kind: "shopping_centre", x: 0, z: 0, rotY: 0, w: MALL.w, d: MALL.d, floors: 3, seed: 7, color: 0xe6d3b0, wall: "stucco", style: "boulevard", roof: "flat", sign: -1 };
const HALF = MALL.w / 2;
const OUTSIDE = 6;
const range = (from: number, to: number, step: number): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

function carve(...draw: readonly ((site: Site, building: Building) => void)[]) {
  const site = new Site();
  site.clear(0, 0);
  site.open(CENTRE, 0);
  for (const part of draw) part(site, CENTRE);
  const { position, index } = site.stone.outline();
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 4)).setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(geometry);
  mesh.scale.setScalar(MASONRY_UNIT);
  mesh.updateMatrixWorld();
  return (from: Point, heading: Point): number => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...heading)).intersectObject(mesh)[0]?.distance ?? Infinity;
}

const shell = carve(raiseShoppingCentre);
const fromAfar = carve(raiseShoppingCentre, glazeFromAfar);

it("leaves both doors of the plan open to walk through", () => {
  for (const y of range(0.1, 2.4, 0.46)) {
    for (const x of range(ENTRANCE.x0 + 0.05, ENTRANCE.x1 - 0.05, 0.39)) expect(shell([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
    for (const z of range(SIDE_DOOR.z0 + 0.05, SIDE_DOOR.z1 - 0.05, 0.29)) expect(shell([-HALF - OUTSIDE, y, z], [1, 0, 0]), `${z} ${y}`).toBeGreaterThan(OUTSIDE + 3);
  }
});

it("opens the whole vault to the street as one arch, and closes it with glass from afar", () => {
  for (const x of range(0.21 - WELL.x1, WELL.x1 - 0.2, 0.61)) {
    const top = VAULT.spring + (VAULT.ridge - VAULT.spring) * Math.sqrt(1 - (x / WELL.x1) ** 2);
    for (const y of range(ENTRANCE.h + 2.4, top - 0.2, 0.67)) {
      expect(shell([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeGreaterThan(OUTSIDE + 3);
      expect(fromAfar([x, y, OUTSIDE], [0, 0, -1]), `${x} ${y}`).toBeLessThan(OUTSIDE + 0.5);
    }
  }
});

const HEIGHTS = range(0.13, DECK + 1, 0.83);
const isSideDoor = (y: number, z: number) => y < SIDE_DOOR.h + 0.1 && z > SIDE_DOOR.z0 - 0.1 && z < SIDE_DOOR.z1 + 0.1;
const SIDES: readonly (readonly [name: string, spots: readonly number[], hit: (at: number, y: number) => number])[] = [
  ["front", range(0.17 - HALF, HALF - 0.1, 0.71), (x, y) => fromAfar([x, y, OUTSIDE], [0, 0, -1])],
  ["back", range(0.17 - HALF, HALF - 0.1, 0.71), (x, y) => fromAfar([x, y, -MALL.d - OUTSIDE], [0, 0, 1])],
  ["right", range(0.17 - MALL.d, -0.1, 0.71), (z, y) => fromAfar([HALF + OUTSIDE, y, z], [-1, 0, 0])],
  ["left", range(0.17 - MALL.d, -0.1, 0.71), (z, y) => (isSideDoor(y, z) ? 0 : fromAfar([-HALF - OUTSIDE, y, z], [1, 0, 0]))],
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
