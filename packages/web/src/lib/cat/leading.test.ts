import { describe, expect, it } from "vitest";
import type { Vec } from "../world/sculptor.ts";
import { CAT } from "./beast.ts";
import type { Moment } from "./journey.ts";
import { KEEPS, Leading, type Route } from "./leading.ts";

const FRAME = 1 / 60;
const STOREY: Vec = [0, -3.2, -9.55];
const WAITS: Vec = [1.05, 0, -1.9];
const lower = ([x, y, z]: Vec, storeys: number): Vec => [x + STOREY[0] * storeys, y + STOREY[1] * storeys, z + STOREY[2] * storeys];
const DOOR: readonly Vec[] = [[0, 0, -2.5], [0, -3.2, -6.95]];
const STAIRS: Route = { points: [...DOOR.map((at) => lower(at, -1)), WAITS, ...DOOR, lower(WAITS, 1)], waitsAt: 2, turn: 0.4 };

const apart = (a: Vec, b: Moment) => Math.hypot(a[0] - b.x, a[1] - b.y, a[2] - b.z);
const offTheRoute = ({ x, y, z }: Moment) =>
  Math.min(...STAIRS.points.slice(1).map((to, i) => {
    const from = STAIRS.points[i]!;
    const [along, at] = [to.map((value, axis) => value - from[axis]!), [x, y, z].map((value, axis) => value - from[axis]!)];
    const share = Math.min(1, Math.max(0, along.reduce((sum, value, axis) => sum + value * at[axis]!, 0) / along.reduce((sum, value) => sum + value * value, 0)));
    return Math.hypot(...at.map((value, axis) => value - along[axis]! * share));
  }));

function chase(speed: number, from: Vec, seconds: number): { readonly led: Moment; readonly you: Vec }[] {
  const leading = new Leading(CAT, STAIRS);
  const way: Vec[] = [from, ...DOOR];
  let [you, leg] = [from, 1];
  return Array.from({ length: seconds / FRAME }, () => {
    let left = speed * FRAME;
    while (left > 0 && leg < way.length) {
      const [to, at] = [way[leg]!, you];
      const far = Math.hypot(...to.map((value, axis) => value - at[axis]!));
      const share = Math.min(1, left / far);
      you = [at[0] + (to[0] - at[0]) * share, at[1] + (to[1] - at[1]) * share, at[2] + (to[2] - at[2]) * share];
      left -= far;
      if (share === 1) leg += 1;
    }
    return { led: leading.step([you], FRAME), you };
  });
}

describe("the cat who is one door ahead", () => {
  it("sits by the door until somebody comes near", () => {
    const leading = new Leading(CAT, STAIRS);
    const led = Array.from({ length: 300 }, () => leading.step([[-1.5, 0, 2.2]], FRAME)).at(-1)!;
    expect(Math.hypot(led.x - WAITS[0], led.z - WAITS[2])).toBeLessThan(0.15);
    expect([led.y, led.heading, led.pitch]).toEqual([0, STAIRS.turn, 0]);
    expect(led.pose.pelvis[0]).toBeCloseTo(CAT.poses.sit.pelvis[0]!);
  });

  it.each([1, 2.5, 5, 13.6])("is never caught by somebody who follows at %d m/s, and never leaves her way", (speed) => {
    for (const across of [-2.8, -1.4, 0, 1.4, 2.8]) {
      for (const { led, you } of chase(speed, [across, 0, 2.4], 14)) {
        expect(apart(you, led)).toBeGreaterThanOrEqual(KEEPS - 0.05);
        expect(offTheRoute(led)).toBeLessThan(0.16);
      }
    }
  });

  it("waits by the next door in the end, on its floor", () => {
    const { led } = chase(2.5, [0, 0, 2.4], 14).at(-1)!;
    const next = lower(WAITS, 1);
    expect(Math.hypot(led.x - next[0], led.z - next[2])).toBeLessThan(0.15);
    expect(led.y).toBeCloseTo(next[1]);
    expect(led.pitch).toBeCloseTo(0);
  });

  it("moves without a jump before somebody who walks", () => {
    const way = chase(1.4, [0, 0, 2.4], 14).map(({ led }) => led);
    for (const [i, { x, y, z, heading, pitch }] of way.slice(1).entries()) {
      const last = way[i]!;
      expect(Math.hypot(x - last.x, y - last.y, z - last.z)).toBeLessThan(0.09);
      expect(Math.cos(heading - last.heading)).toBeGreaterThan(Math.cos(0.3));
      expect(Math.abs(pitch - last.pitch)).toBeLessThan(0.2);
    }
  });

  it("goes on from the same place when the storeys change under her", () => {
    const before = chase(5, [0, 0, 2.4], 1.4).at(-1)!.led;
    const here: Vec = [before.x - STOREY[0], before.y - STOREY[1], before.z - STOREY[2]];
    const after = new Leading(CAT, STAIRS, here).step([[0, 2.4, 6.2]], FRAME);
    expect(Math.hypot(after.x - here[0], after.y - here[1], after.z - here[2])).toBeLessThan(0.12);
    const elsewhere = new Leading(CAT, STAIRS, [0, 40, 0]).step([], FRAME);
    expect(Math.hypot(elsewhere.x - WAITS[0], elsewhere.z - WAITS[2])).toBeLessThan(0.15);
  });
});
