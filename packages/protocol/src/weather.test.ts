import { describe, expect, it } from "vitest";
import { DAY_SECONDS, weatherAt } from "./weather.ts";

const SEEDS = [1, 77, 1_999_999_999];
const watch = (seed: number, days = 400) => Array.from({ length: days * DAY_SECONDS }, (_, second) => weatherAt(second, seed));

describe("the weather", () => {
  it.each(SEEDS)("is dry most of the time and rains now and then with seed %i", (seed) => {
    const seen = watch(seed);
    const rainy = seen.filter(({ rain }) => rain > 0).length / seen.length;
    expect(rainy).toBeGreaterThan(0.015);
    expect(rainy).toBeLessThan(0.08);
  });

  it.each(SEEDS)("never jumps, and shows a rainbow only where the sun meets the last of the rain, with seed %i", (seed) => {
    const seen = watch(seed);
    const steps = seen.slice(1).map((now, i) => ({ before: seen[i]!, now }));
    const bows = seen.filter(({ rainbow }) => rainbow > 0);
    const risings = steps.filter(({ before, now }) => before.rainbow === 0 && now.rainbow > 0);
    expect(steps.filter(({ before, now }) => (["rain", "wet", "rainbow"] as const).some((part) => Math.abs(now[part] - before[part]) > 0.15))).toEqual([]);
    expect(bows.filter(({ rain, wet }) => rain > 0.3 || wet < 0.4)).toEqual([]);
    expect(risings.filter(({ now }) => now.rain < 0.1)).toEqual([]);
    expect(seen.some(({ rainbow }) => rainbow === 1)).toBe(true);
  });
});
