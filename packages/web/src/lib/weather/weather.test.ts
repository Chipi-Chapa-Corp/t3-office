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
    for (const [i, now] of seen.entries()) {
      const before = seen[Math.max(0, i - 1)]!;
      for (const part of ["rain", "wet", "rainbow"] as const) expect(Math.abs(now[part] - before[part])).toBeLessThan(0.15);
      if (now.rainbow > 0) expect(now.rain).toBeLessThan(0.3);
      if (now.rainbow > 0) expect(now.wet).toBeGreaterThan(0.4);
      if (now.rainbow > 0 && before.rainbow === 0) expect(now.rain).toBeGreaterThan(0.1);
    }
    expect(seen.some(({ rainbow }) => rainbow === 1)).toBe(true);
  });
});
