import { describe, expect, it } from "vitest";
import { seeded } from "../world/random.ts";
import type { Vec } from "../world/sculptor.ts";
import { Guide } from "./guide.ts";

const DT = 1 / 30;
const FASTEST = 2.6;

describe("Zaplatka shows the way", () => {
  it("runs to every door without a jump, however often the door changes, and sits down there", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const random = seeded(seed);
      const guide = new Guide();
      let clock = 100;
      let goal: Vec = [0, 0, 0];
      let before = guide.lead(goal, 0, clock);
      for (let i = 0; i < 1_500; i += 1) {
        if (random() < 0.008) goal = [goal[0] + random() * 6, 0, random() * 2 - 1];
        clock += DT;
        const now = guide.lead(goal, 0, clock);
        expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(FASTEST * DT);
        before = now;
      }
      for (let i = 0; i < 60; i += 1) before = guide.lead(goal, 0, (clock += 1));
      expect([before.x, before.z]).toEqual([goal[0], goal[2]].map((value) => expect.closeTo(value, 3)));
    }
  });

  it("is simply there already when the place is another one", () => {
    const guide = new Guide();
    guide.lead([0, 0, 0], 0, 100);
    expect(guide.lead([0, 0, 160], 0, 101)).toMatchObject({ x: 0, z: 160 });
  });
});
