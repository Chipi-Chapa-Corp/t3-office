import { describe, expect, it } from "vitest";
import { blockAt } from "./bump.ts";
import { stepAside } from "./wayside.ts";

const PACE = 6;
const carAt = (z: number, speed: number) => ({ ...blockAt(0, z, 0, 0.8, 1.92, 0.24), vx: 0, vz: speed });

function meetOnTheRoad(speed: number, side: number) {
  const person = { x: side, z: 0 };
  let [closest, z] = [Infinity, -40];
  for (const dt = 1 / 60; z < 20; z += speed * dt) {
    const [x] = stepAside(person.x, person.z, [carAt(z, speed)]);
    person.x += Math.max(-PACE * dt, Math.min(PACE * dt, x));
    if (Math.abs(z) < 1.92) closest = Math.min(closest, Math.abs(person.x));
  }
  return { closest, person };
}

describe("somebody in the way of a car", () => {
  it.each([4, 12, 24])("is out of its way in time at %i m/s, also in the middle of the road", (speed) => {
    for (const side of [0, 0.3, -0.7]) expect(meetOnTheRoad(speed, side).closest).toBeGreaterThan(0.8 + 0.3);
  });

  it("goes to the nearer side", () => {
    expect(meetOnTheRoad(12, -0.2).person.x).toBeLessThan(0);
    expect(meetOnTheRoad(12, 0.2).person.x).toBeGreaterThan(0);
  });

  it("is left alone by a parked car and by one that drives past", () => {
    expect(stepAside(0, 0, [carAt(-3, 0)])).toEqual([0, 0]);
    expect(stepAside(2, 0, [carAt(-3, 12)])).toEqual([0, 0]);
    expect(stepAside(0, 0, [carAt(8, 12)])).toEqual([0, 0]);
  });
});
