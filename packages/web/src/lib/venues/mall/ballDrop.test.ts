import type { Bench } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import type { Vec } from "../../world/sculptor.ts";
import type { Deed } from "../venue.ts";
import { type Ball, BALLS, runBalls } from "./ballDrop.ts";
import { rollBall } from "./ballRun.ts";

const run = rollBall();

function watch(shared: Map<string, Bench>, now: () => number) {
  const [balls, heard] = [new Map<Ball, Vec>(), [] as Vec[]];
  let deed: Deed | null = null;
  const step = runBalls({
    notes: { read: (name) => shared.get(name) ?? null, write: (name, work) => void shared.set(name, { id: name, work, by: "", at: now() * 1000 }) },
    move: (ball, { at }) => void balls.set(ball, at),
    show: (ball, isShown) => void (isShown || balls.delete(ball)),
    play: (_, at) => void heard.push(at),
    offer: (offered) => void (deed = offered),
  });
  return {
    balls,
    heard,
    step(clock: number): Deed | null {
      deed = null;
      step(clock);
      return deed;
    },
  };
}

describe("dropping a ball", () => {
  it("shows everybody the same run, however fast their computer is and whenever they came in", () => {
    let clock = 1000;
    const shared = new Map<string, Bench>();
    const [fast, slow] = [watch(shared, () => clock), watch(shared, () => clock)];
    fast.step(clock)!.press();
    const start = clock;
    for (let frame = 0; frame < 30 * 60; frame += 1) {
      clock = start + frame / 60;
      fast.step(clock);
      if (frame % 7 === 0) {
        slow.step(clock);
        expect([...slow.balls]).toEqual([...fast.balls]);
      }
    }
    const late = watch(shared, () => clock);
    late.step(clock);
    expect(late.balls.size).toBe(1);
    expect([...late.balls]).toEqual([...fast.balls]);
    expect(late.heard, "chimes of the past").toEqual([]);
  });

  it("rings every chime once and in order, also on a computer that stutters", () => {
    for (const pace of [1 / 60, 0.35]) {
      let clock = 50;
      const hall = watch(new Map(), () => clock);
      hall.step(clock)!.press();
      for (; clock < 50 + run.seconds + 2; clock += pace) hall.step(clock);
      expect(hall.heard.slice(0, -1)).toEqual(run.strikes.map(({ at }) => at));
      expect(hall.heard).toHaveLength(run.strikes.length + 1);
    }
  });

  it("lets a crowd drop as many balls as there are, one after another, and never takes one away on its run", () => {
    let clock = 0;
    const shared = new Map<string, Bench>();
    const hall = watch(shared, () => clock);
    const drops: number[] = [];
    for (; clock < 200; clock += 0.1) {
      const running = new Map([...shared].filter(([, { at }]) => clock - at / 1000 < run.seconds));
      const deed = hall.step(clock);
      if (deed) {
        deed.press();
        drops.push(clock);
      }
      for (const [name, note] of running) expect(shared.get(name)).toBe(note);
    }
    expect(drops.length).toBeGreaterThan(BALLS.length * 2);
    expect(Math.min(...drops.slice(1).map((at, i) => at - drops[i]!))).toBeGreaterThan(1.9);
    expect(new Set([...shared.values()].map(({ work }) => work)).size).toBeGreaterThan(3);
  });
});
