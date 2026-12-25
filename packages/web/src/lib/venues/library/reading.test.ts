import { describe, expect, it } from "vitest";
import { readingAt } from "./reading.ts";

const WORDS = 34;
const moments = Array.from({ length: 400 }, (_, i) => i * 0.1);

describe("the evening she reads it aloud", () => {
  it("says every word once, in order, before it is over", () => {
    const spoken = moments.filter((since) => !readingAt(WORDS, since).isOver).map((since) => readingAt(WORDS, since).spoken);
    expect(spoken[0]).toBe(0);
    expect(spoken.at(-1)).toBe(WORDS);
    expect(spoken.every((count, i) => i === 0 || count - spoken[i - 1]! === 0 || count - spoken[i - 1]! === 1)).toBe(true);
  });

  it("stays over for everybody who comes later", () => {
    const over = moments.findIndex((since) => readingAt(WORDS, since).isOver);
    expect(over).toBeGreaterThan(0);
    expect(moments.slice(over).every((since) => readingAt(WORDS, since).isOver)).toBe(true);
    expect(readingAt(WORDS, 80_000).isOver).toBe(true);
  });
});
