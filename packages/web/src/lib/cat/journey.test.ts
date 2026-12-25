import { type CatPlan, WORLD_SCALE, catArrivesAt } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { CAT } from "./beast.ts";
import { journey } from "./journey.ts";
import { PARTS } from "./rig.ts";

const FRAME_MS = 1000 / 60;
const plan: CatPlan = {
  startsAt: 50_000,
  from: { x: 500, y: 300, height: 0.5, angle: 0, doing: "curl" },
  path: [{ x: 500, y: 322 }, { x: 560, y: 322 }, { x: 560, y: 400 }],
  pace: "walk",
  spot: { x: 582, y: 400, height: 0.473, angle: -Math.PI / 2, doing: "loaf" },
};

describe("the way of the cat", () => {
  it.each(["walk", "trot"] as const)("has no jump in place, heading or pose: %s", (pace) => {
    const going = { ...plan, pace };
    let last = journey(CAT, going, going.startsAt);
    for (let now = going.startsAt; now < catArrivesAt(going) + 3000; now += FRAME_MS) {
      const next = journey(CAT, going, now);
      expect(Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z), `place at ${now - going.startsAt}`).toBeLessThan(0.08);
      expect(Math.cos(next.heading - last.heading), `heading at ${now - going.startsAt}`).toBeGreaterThan(Math.cos(0.35));
      for (const part of ["at", "pelvis", "loin", "chest", "neck", "head", "bun"] as const) for (const [i, value] of next.pose[part].entries()) expect(Math.abs(value - last.pose[part][i]!), `${part} at ${now - going.startsAt}`).toBeLessThan(0.12);
      expect(next.y).toBeGreaterThanOrEqual(-0.001);
      last = next;
    }
  });

  it("begins and ends in her two resting places", () => {
    const [start, end] = [journey(CAT, plan, plan.startsAt), journey(CAT, plan, catArrivesAt(plan) + 5000)];
    expect([start.x, start.z]).toEqual([plan.from.x * WORLD_SCALE, plan.from.y * WORLD_SCALE]);
    expect([end.x, end.z, end.heading]).toEqual([plan.spot.x * WORLD_SCALE, plan.spot.y * WORLD_SCALE, plan.spot.angle]);
    expect(PARTS.every((part) => end.pose[part].every(Number.isFinite))).toBe(true);
    expect(end.pose.bun[0]).toBe(1);
  });
});
