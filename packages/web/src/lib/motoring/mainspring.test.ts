import type { Bench } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { HANDS_OFF } from "./chassis.ts";
import { type Clockwork, Mainspring } from "./mainspring.ts";
import { MODELS } from "./models.ts";

const FRAME = 1 / 60;
const MINUTES = 60_000;
const clockwork: Clockwork = MODELS.racer.clockwork!;
const wound = (work: string, at = 0): Bench => ({ id: "motor-racer-1", work, by: "ann", at });
const forward = { ...HANDS_OFF, drive: 1 };

function windUp(turns: number): Mainspring {
  const spring = new Mainspring(clockwork);
  for (let turn = 0; turn < turns; turn += 1) spring.hear(wound(spring.crank()), false, 0);
  return spring;
}

function roll(spring: Mainspring, metres: number): void {
  for (let gone = 0; gone < metres; gone += 0.1) spring.step(0.1, FRAME);
}

describe("the spring of the tin racer", () => {
  it("stands under its cover until somebody puts the key in, and again when nobody has touched it for long", () => {
    const spring = new Mainspring(clockwork);
    spring.hear(null, false, 0);
    expect([spring.hasKey, spring.cover]).toEqual([false, 1]);
    spring.hear(wound("1.00"), false, 0);
    for (let i = 0; i < 120; i += 1) spring.step(0, FRAME);
    expect([spring.hasKey, spring.cover, spring.wound]).toEqual([true, 0, 1]);
    spring.hear(wound("1.00"), false, 11 * MINUTES);
    expect([spring.hasKey, spring.wound]).toEqual([false, 0]);
  });

  it("keeps its key while the car is out, however long ago it was wound", () => {
    const spring = windUp(3);
    spring.hear(wound("3.00"), true, 60 * MINUTES);
    expect(spring.hasKey).toBe(true);
  });

  it("takes no more turns than it has", () => {
    expect(windUp(20).wound).toBe(clockwork.turns);
    expect(windUp(clockwork.turns).isFull).toBe(true);
  });

  it("pulls harder the more it is wound, and not at all when it has run down", () => {
    const pullOf = (turns: number) => windUp(turns).pull(forward, 0).drive;
    expect(pullOf(0)).toBe(0);
    expect(pullOf(1)).toBeGreaterThan(0.4);
    expect(pullOf(clockwork.turns)).toBeCloseTo(1, 5);
    expect(pullOf(4)).toBeGreaterThan(pullOf(1));
  });

  it("slows the car down by itself when it has run down, and lets it stand", () => {
    const heldAt = (speed: number) => windUp(0).pull(forward, speed).drive;
    expect([heldAt(8) < 0, heldAt(-8) > 0, heldAt(0)]).toEqual([true, true, 0]);
  });

  it("still brakes when it has run down", () => {
    expect(windUp(0).pull({ ...HANDS_OFF, drive: -1 }, 6).drive).toBe(-1);
  });

  it("carries the car as far as it was wound, backwards or forwards", () => {
    const spring = windUp(2);
    roll(spring, clockwork.metresPerTurn * 1.5);
    expect(spring.wound).toBeCloseTo(0.5, 1);
    roll(spring, clockwork.metresPerTurn);
    expect(spring.wound).toBe(0);
  });

  it("tells the others once a turn, and once when it has run down", () => {
    const spring = windUp(3);
    const told: string[] = [];
    for (let i = 0; i < 1000; i += 1) {
      spring.step(0.1, FRAME);
      const news = spring.tellSpent();
      if (news) told.push(news);
    }
    expect(told).toHaveLength(3);
    expect(Number(told.at(-1))).toBe(0);
  });
});
