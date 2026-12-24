import { Vector3 } from "three";
import { expect, it } from "vitest";
import { heightOf } from "./site.ts";
import type { Building } from "./plan.ts";
import { clearArm, clearSeat } from "./viewpoint.ts";

const shop: Building = { kind: "shop", x: 10, z: 0, rotY: Math.PI / 2, w: 12, d: 9, floors: 3, seed: 1, color: 0, wall: "brick", roof: "flat", style: "terrace", sign: 0, address: null };
const chest = new Vector3(0, 1.3, 0);

it("stops the camera in front of a house, whichever way the house is turned", () => {
  for (const rotY of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const [sin, cos] = [Math.sin(rotY), Math.cos(rotY)];
    const ahead = new Vector3(-sin, 0, -cos);
    const house = { ...shop, rotY, x: ahead.x * 20, z: ahead.z * 20 };
    const arm = clearArm(chest, ahead, 80, [house]);
    expect(arm).toBeGreaterThan(17);
    expect(arm).toBeLessThan(20);
    expect(clearArm(chest, ahead.clone().negate(), 80, [house])).toBe(80);
  }
});

it("lets the camera look over a roof", () => {
  const house = { ...shop, x: 0, z: -20, rotY: 0 };
  const steep = new Vector3(0, heightOf(house) + 3, -20).normalize();
  expect(clearArm(chest, steep, 80, [house])).toBe(80);
});

it("looks into a shop from outside, but never from inside the house next door", () => {
  const home = { ...shop, x: 0, z: 4, rotY: 0 };
  const next = { ...shop, x: 12.1, z: 4, rotY: 0 };
  const towardsStreet = new Vector3(0, 0.6, 0.8);
  const towardsNeighbour = new Vector3(0.96, 0.28, 0);
  expect(clearSeat(chest, towardsStreet, 20, [home, next], home)).toBe(20);
  expect(clearSeat(chest, towardsNeighbour, 12, [home, next], home)).toBeLessThan(6.4);
  expect(clearSeat(chest, towardsNeighbour, 40, [home, next], home)).toBe(40);
  const below = new Vector3(4, -1.6, 0);
  for (const pitch of [0, 0.2, 0.5, 0.9]) {
    const slope = new Vector3(Math.cos(pitch), Math.sin(pitch), 0);
    const arm = clearSeat(below, slope, 6, [home, next], home);
    expect(below.x + slope.x * arm).toBeLessThanOrEqual(6.1 + 1e-9);
  }
});
