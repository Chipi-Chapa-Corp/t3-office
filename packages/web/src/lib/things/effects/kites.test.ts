import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DOWNWIND } from "../../world/wind.ts";
import { Kite } from "./kites.ts";

const STEP = 1 / 60;

function flyFor(seconds: number, isOutdoors: boolean, handAt: (now: number) => THREE.Vector3 = () => new THREE.Vector3(0, 1.3, 0)) {
  const kite = new Kite(handAt(0), 2);
  const heights: number[] = [];
  for (let now = 0; now < seconds; now += STEP) {
    kite.fly(handAt(now), isOutdoors, now, STEP);
    kite.drag(kite.at, now, STEP);
    if (now > 8) heights.push(kite.at.y);
  }
  return { kite, heights };
}

describe("a kite", () => {
  it("climbs high above its pilot, downwind, and stays up in every lull", () => {
    const { kite, heights } = flyFor(90, true);
    expect(Math.min(...heights)).toBeGreaterThan(3.5);
    expect(Math.max(...heights)).toBeLessThan(14);
    expect(kite.at.x * DOWNWIND[0] + kite.at.z * DOWNWIND[1]).toBeGreaterThan(1);
  });

  it("dances with the gusts instead of standing still", () => {
    const { heights } = flyFor(60, true);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1.5);
  });

  it("stays below the ceiling of a room", () => {
    const { heights } = flyFor(20, false);
    expect(Math.max(...heights)).toBeLessThan(2.6);
  });

  it("follows a running pilot on its line, tail and all", () => {
    const { kite } = flyFor(12, true, (now) => new THREE.Vector3(-now * 5, 1.3, 0));
    expect(kite.at.distanceTo(new THREE.Vector3(-60, 1.3, 0))).toBeLessThan(11);
    expect(kite.tail.at(-1)!.distanceTo(kite.at)).toBeLessThan(3);
  });

  it("points a proper frame at the pilot in every position", () => {
    const { kite } = flyFor(10, true);
    const frame = kite.frame(new THREE.Matrix4());
    expect(frame.determinant()).toBeGreaterThan(0);
    expect(new THREE.Vector3(0, 1, 0).transformDirection(frame).dot(new THREE.Vector3(0, 1.3, 0).sub(kite.at).normalize())).toBeLessThan(-0.99);
  });
});
