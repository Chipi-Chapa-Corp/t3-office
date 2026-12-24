import { describe, expect, it } from "vitest";
import { Floors, type Foothold } from "../../world/floors.ts";
import { callLift } from "../moving/lift.ts";
import { type LiftPost, planMallFloors } from "./mallFloors.ts";
import { ESCALATOR_RUN, ESCALATORS, LIFT, MALL, STAIRWELL } from "./mallPlan.ts";

const FRAME = 1 / 60;
const PACE = 2;
const HOME = { x: 0, y: 0, z: 0, rotY: 0 };
const post: LiftPost = { call: { from: 0, to: 0, at: 0 } };
const floors = new Floors([planMallFloors(HOME, post)], () => -1);

function go(from: Foothold, spots: readonly (readonly [number, number])[], clock = 0): { readonly at: Foothold; readonly steepest: number } {
  let [at, steepest] = [from, 0];
  for (const [x, z] of spots) {
    for (let i = 0; i < 1200 && Math.hypot(x - at.x, z - at.z) > 0.05; i += 1) {
      const long = Math.hypot(x - at.x, z - at.z);
      const stride = Math.min(long, PACE * FRAME) / long;
      const next = floors.walk(at, { x: at.x + (x - at.x) * stride, z: at.z + (z - at.z) * stride }, clock);
      steepest = Math.max(steepest, Math.abs(floors.levelOf(next, clock) - floors.levelOf(at, clock)));
      at = next;
    }
  }
  return { at, steepest };
}

const enter = (x: number, z: number, y = 0): Foothold => ({ x, z, floor: floors.under(x, y, z, 0).floor });

describe("walking in the shopping centre", () => {
  it("climbs the stairs from the ground floor to the terrace, one step at a time", () => {
    const [near, far] = [(STAIRWELL.z1 - 27.85) / 2, (STAIRWELL.z0 - 27.85) / 2];
    const turn: [number, number][] = [[-12.2, near], [-19, near], [-19, far], [-12.2, far]];
    const { at, steepest } = go(enter(-8, near), [...turn, ...turn, ...turn]);
    expect(floors.levelOf(at, 0)).toBeCloseTo(12, 5);
    expect(steepest).toBeLessThanOrEqual(0.2501);
  });

  it("carries somebody who stands still on every escalator to its end and lets them off there", () => {
    for (const { from, x, foot, heading, goesUp } of ESCALATORS) {
      const [before, start] = goesUp ? [foot - heading * 0.6, foot + heading * 0.4] : [foot + heading * (ESCALATOR_RUN + 0.6), foot + heading * (ESCALATOR_RUN - 0.4)];
      const [low, high] = [from * MALL.storey, (from + 1) * MALL.storey];
      let { at } = go(enter(x, before, goesUp ? low : high), [[x, start]]);
      let seconds = 0;
      for (; seconds < 40; seconds += FRAME) {
        const { x: dx, z: dz } = floors.driftOf(at, seconds);
        if (dx === 0 && dz === 0) break;
        at = floors.walk(at, { x: at.x + dx * FRAME, z: at.z + dz * FRAME }, seconds);
      }
      expect(floors.levelOf(at, 0)).toBeCloseTo(goesUp ? high : low, 5);
      expect(seconds).toBeGreaterThan(15);
      expect(seconds).toBeLessThan(25);
    }
  });

  it("keeps people out of the hole and out of the lift shaft while the car is elsewhere", () => {
    const upstairs = go(enter(-8, -10, 4), [[0, -10]]).at;
    expect(floors.levelOf(upstairs, 0)).toBe(4);
    expect(upstairs.x).toBeLessThan(-6.5);
    const atDoor = go(enter(0, -24, 4), [[0, -21]]).at;
    expect(floors.levelOf(atDoor, 0)).toBe(4);
    expect(atDoor.z).toBeLessThan(LIFT.car.z0);
  });

  it("takes people up in the lift to the terrace, and they walk out of it", () => {
    post.call = { from: 0, to: 0, at: 0 };
    const inside = go(enter(0, -24.5), [[0, -21.2]]).at;
    post.call = callLift(post.call, MALL.storey * MALL.storeys, 10);
    expect(floors.levelOf(inside, 14)).toBeGreaterThan(1);
    const { at } = go(inside, [[0, -25]], 60);
    expect(floors.levelOf(at, 60)).toBe(12);
    expect(at.z).toBeCloseTo(-25, 1);
    post.call = { from: 0, to: 0, at: 0 };
  });
});
