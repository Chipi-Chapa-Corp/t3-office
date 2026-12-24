import { Vector3 } from "three";
import { expect, it } from "vitest";
import { heightOf } from "./architecture.ts";
import type { Building } from "./plan.ts";
import { clearArm } from "./viewpoint.ts";

const shop: Building = { kind: "shop", x: 10, z: 0, rotY: Math.PI / 2, w: 12, d: 9, floors: 3, seed: 1, color: 0, wall: "brick", roof: "flat", style: "terrace", sign: 0 };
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
