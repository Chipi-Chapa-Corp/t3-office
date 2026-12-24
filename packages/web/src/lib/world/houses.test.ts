import { expect, it } from "vitest";
import { planGround } from "./houses/groundPlan.ts";
import { isOpen, isTouching, surveyLots } from "./houses/house.ts";
import { fitsShed, isYard, planYard, roomBehind } from "./houses/yard.ts";
import { Masonry } from "./masonry.ts";
import type { Building, HouseStyle } from "./plan.ts";
import { Stance } from "./stance.ts";

const STYLES: readonly HouseStyle[] = ["terrace", "boulevard", "canal", "painted", "deco", "loft", "timber"];
const HOUSE: Building = { kind: "shop", x: 0, z: 0, rotY: 0, w: 6, d: 6.6, floors: 3, seed: 1, color: 0xffffff, wall: "brick", style: "terrace", roof: "flat", sign: -1, address: null };

it("keeps doors, gates, bays and windows of a ground floor clear of each other", () => {
  for (const style of STYLES) {
    for (let seed = 1; seed < 40; seed += 1) {
      const w = 4.4 + (seed % 12) * 0.36;
      const { door, windows, bay, gate } = planGround({ ...HOUSE, style, seed, w });
      const taken = [door, ...windows, ...(gate ? [gate] : []), ...(bay ? [{ x: bay.x, w: (bay.half + bay.out) * 2 }] : [])].toSorted((a, b) => a.x - b.x);
      const edges = [-w / 2, ...taken.flatMap((opening) => [opening.x - opening.w / 2, opening.x + opening.w / 2]), w / 2];
      expect(edges, `${style} ${seed} ${w}`).toEqual(edges.toSorted((a, b) => a - b));
    }
  }
});

it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2])("sees the neighbours of a house turned by %f", (rotY) => {
  const beside = (along: number, back: number, turn = 0): Building => ({
    ...HOUSE,
    x: along * Math.cos(rotY) - back * Math.sin(rotY),
    z: -along * Math.sin(rotY) - back * Math.cos(rotY),
    rotY: rotY + turn,
    floors: 5,
  });
  const lotOf = (...others: readonly Building[]) => {
    const house = beside(0, 0);
    return surveyLots([house, ...others]).get(house)!;
  };
  const between = lotOf(beside(-6.06, 0), beside(9.2, 0));
  expect(isTouching(between.left)).toBe(true);
  expect(isTouching(between.right)).toBe(false);
  expect(isOpen(between.right)).toBe(false);
  const corner = lotOf(beside(6.06, 0), beside(-14, 0), beside(0, 9));
  expect(isOpen(corner.left)).toBe(true);
  expect(isTouching(corner.right)).toBe(true);
  expect(isTouching(lotOf(beside(6.3, 0, 0.24)).right)).toBe(false);
  const crossed = lotOf(beside(9.7, 6, Math.PI / 2));
  expect(isTouching(crossed.right)).toBe(false);
  expect(isOpen(crossed.right)).toBe(false);
});

it("puts a shed only where people can still pass, clear of the back door and the kitchen window", () => {
  let sheds = 0;
  for (const style of STYLES) {
    for (let seed = 1; seed < 60; seed += 1) {
      const house = { ...HOUSE, style, seed, w: 4.4 + (seed % 12) * 0.36 };
      const { door, kitchen, shed } = planYard(house);
      if (!shed) continue;
      sheds += 1;
      for (const { x, w } of [door, kitchen]) expect(Math.abs(shed.x - x), `${style} ${seed}`).toBeGreaterThan((shed.w + w) / 2 + 0.3);
    }
  }
  expect(sheds).toBeGreaterThan(20);
  expect(fitsShed(3)).toBe(false);
});

it.each([0, Math.PI / 2, 0.4])("measures the room behind a house turned by %f", (rotY) => {
  const behind = (gap: number, along = 0): Building => {
    const back = HOUSE.d * 2 + gap;
    return { ...HOUSE, x: along * Math.cos(rotY) - back * Math.sin(rotY), z: -along * Math.sin(rotY) - back * Math.cos(rotY), rotY: rotY + Math.PI };
  };
  const house = { ...HOUSE, rotY };
  expect(roomBehind(house, [house])).toBe(Infinity);
  expect(roomBehind(house, [house, behind(3)])).toBeCloseTo(3);
  expect(isYard(roomBehind(house, [house, behind(1)]))).toBe(false);
  expect(roomBehind(house, [house, behind(3, 9)])).toBe(Infinity);
});

it("drops the thin sides of a detail long before its front", () => {
  const drawn = (draw: (stone: Masonry) => void) => {
    const stance = new Stance();
    const stone = new Masonry(stance);
    stone.open();
    stance.stand(0, 0, 0, 0);
    draw(stone);
    return stone.pack().shown.map((indices) => indices / 6);
  };
  expect(drawn((stone) => stone.relief(0, 0, 1, 1, 0.06, 0))).toEqual([4, 1, 1]);
  expect(drawn((stone) => stone.beam([0, 0], [1, 1], 0.07, 0.05, 0))).toEqual([3, 1, 1]);
  expect(drawn((stone) => stone.box(0, 0, 0, 1, 1, 1, 0))).toEqual([6, 6, 6]);
  expect(drawn((stone) => stone.relief(0, 0, 0.04, 1, 0.02, 0))).toEqual([4, 0, 0]);
});
