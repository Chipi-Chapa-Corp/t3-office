import { describe, expect, it } from "vitest";
import { TICKS_PER_SECOND } from "./game.ts";
import { JUMP, MoonCat } from "./moonCat.ts";
import { ARROWS, DANCE_TICKS, LANES, MoonStep } from "./moonStep.ts";
import { type Press, Run } from "./run.ts";

const CABINET = "seat:moon_cat_cabinet-1-1";
const REACTION = 6;
const HOLDS = [32, 14, 3, 0];
const MOST_TRIED = 20_000;

function copyOf(cat: MoonCat): MoonCat {
  const copy = new MoonCat(1);
  const { blocks, ...rest } = cat;
  Object.assign(copy, rest);
  copy.blocks.splice(0, Infinity, ...blocks);
  return copy;
}

function act(cat: MoonCat, hold: number): MoonCat {
  const next = copyOf(cat);
  let ticks = 0;
  do {
    next.step(ticks < hold ? JUMP : 0);
    ticks += 1;
  } while (!next.isDown && next.height > 0 && (ticks < REACTION || !next.isGrounded));
  return next;
}

function furthestRun(seed: number, seconds: number): number {
  const paths = [new MoonCat(seed)];
  let furthest = 0;
  for (let tried = 0; tried < MOST_TRIED && paths.length > 0 && furthest < seconds * TICKS_PER_SECOND; tried += 1) {
    const cat = paths.pop()!;
    furthest = Math.max(furthest, cat.tick);
    paths.push(...HOLDS.map((hold) => act(cat, hold)).filter((next) => !next.isDown && next.height > 0));
  }
  return furthest / TICKS_PER_SECOND;
}

describe("Moon Cat", () => {
  it("never builds a street that a careful player cannot run", () => {
    for (let seed = 1; seed <= 12; seed += 1) expect(furthestRun(seed * 7919, 100), `seed ${seed}`).toBeGreaterThanOrEqual(100);
  });

  it("ends soon for a player who does nothing", () => {
    const cat = new MoonCat(5);
    while (!cat.isOver) cat.step(0);
    expect(cat.tick).toBeLessThan(10 * TICKS_PER_SECOND);
  });

  it("leaps higher the longer the button is held", () => {
    const leap = (hold: number) => {
      const cat = new MoonCat(5);
      const heights = Array.from({ length: 40 }, (_, i) => (cat.step(i < hold ? JUMP : 0), cat.height));
      return Math.max(...heights) - 30;
    };
    expect(leap(3)).toBeGreaterThan(12);
    expect(leap(12)).toBeGreaterThan(leap(3) + 5);
    expect(leap(30)).toBeGreaterThan(leap(12) + 5);
  });
});

describe("Moon Step", () => {
  it("rewards dancing on the beat and nothing else", () => {
    const dance = (late: number) => {
      const game = new MoonStep();
      const steps = new Map<number, number>();
      for (const { tick, lane } of ARROWS) steps.set(tick + late, (steps.get(tick + late) ?? 0) | lane);
      while (!game.isOver) game.step(steps.get(game.tick + 1) ?? 0);
      return game;
    };
    const [perfect, late, wild] = [dance(0), dance(7), dance(12)];
    expect(perfect.verdicts.every((verdict) => verdict === "perfect")).toBe(true);
    expect(perfect.longest).toBe(ARROWS.length);
    expect(late.score).toBeLessThan(perfect.score);
    expect(late.score).toBeGreaterThan(0);
    expect(wild.share).toBeLessThan(0.5);
  });

  it("gives a jump two arrows and ends with the song", () => {
    const game = new MoonStep();
    while (!game.isOver) game.step(LANES.left);
    expect(game.tick).toBe(DANCE_TICKS);
    expect(game.score).toBeLessThan(200);
  });
});

describe("a run", () => {
  it("looks the same to everybody who hears of it, in whatever portions the news arrives", () => {
    const presses: Press[] = Array.from({ length: 24 }, (_, i) => [20 + i * 17, (i + 1) % 2]);
    const whole = new Run({ by: "a", machine: CABINET, seed: 77, tick: 480, presses });
    for (const _ of whole.play(Infinity));
    const live = new Run({ by: "a", machine: CABINET, seed: 77, tick: 0, presses: [] });
    for (let tick = 15; tick <= 480; tick += 15) {
      live.hear(tick, presses.filter(([at]) => at >= tick - 15 && at < tick));
      for (const _ of live.play(tick - 4));
    }
    for (const _ of live.play(Infinity));
    expect(live.game).toEqual(whole.game);
  });

  it("does not run ahead of the news and refuses news from the past", () => {
    const run = new Run({ by: "a", machine: CABINET, seed: 3, tick: 30, presses: [[10, 1]] });
    for (const _ of run.play(500));
    expect(run.game.tick).toBe(30);
    expect(run.follows(45, [[31, 0], [40, 1]])).toBe(true);
    expect(run.follows(45, [[12, 0]])).toBe(false);
    expect(run.follows(29, [])).toBe(false);
    expect(run.follows(45, [[46, 1]])).toBe(false);
  });
});
