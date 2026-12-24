import { expect, it } from "vitest";
import { planGround } from "./houses/groundPlan.ts";
import { isOpen, isTouching, surveyLots } from "./houses/house.ts";
import type { Building, HouseStyle } from "./plan.ts";

const STYLES: readonly HouseStyle[] = ["terrace", "boulevard", "canal", "painted", "deco", "loft", "timber"];
const HOUSE: Building = { kind: "shop", x: 0, z: 0, rotY: 0, w: 6, d: 6.6, floors: 3, seed: 1, color: 0xffffff, wall: "brick", style: "terrace", roof: "flat", sign: -1 };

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
