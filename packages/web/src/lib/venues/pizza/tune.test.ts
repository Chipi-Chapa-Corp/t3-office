import { describe, expect, it } from "vitest";
import { type Press, press, readTune, secondsOf, writeTune } from "./tune.ts";

const NOW = 1_766_620_000;

describe("a tune on the piano", () => {
  it("is the same for everybody who hears it, however long it lasts", () => {
    let played: readonly Press[] = [];
    for (let i = 0; i < 200; i += 1) {
      const clock = NOW + i * 0.31;
      const before = played;
      played = press(played, i % 9 ? [i % 8] : [i % 8, (i + 2) % 8], clock);
      const text = writeTune(played);
      expect(text.length).toBeLessThanOrEqual(64);
      const heard = readTune({ work: text });
      expect(heard).toEqual(played);
      expect(heard.filter(({ tick }) => before.some((one) => one.tick === tick)).length).toBeGreaterThanOrEqual(Math.min(before.length, 16));
      expect(clock - secondsOf(heard.at(-1)!)).toBeLessThan(0.051);
    }
  });

  it("forgets what was played long ago", () => {
    expect(press(press([], [1], NOW), [2], NOW + 3600)).toHaveLength(1);
  });
});
