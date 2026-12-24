import { describe, expect, it } from "vitest";
import { refineClockOffset } from "./serverClock.ts";

describe("refineClockOffset", () => {
  it("recovers from a welcome handled seconds late and ignores later delayed messages", () => {
    const trueOffset = 5_000;
    const offsetAfter = (delays: readonly number[]): number =>
      delays.reduce(
        (offset, delay) => refineClockOffset(offset, 100_000 + trueOffset, 100_000 + delay),
        Number.NEGATIVE_INFINITY,
      );
    expect(offsetAfter([30_000])).toBe(trueOffset - 30_000);
    expect(offsetAfter([30_000, 40])).toBe(trueOffset - 40);
    expect(offsetAfter([30_000, 40, 12_000, 900])).toBe(trueOffset - 40);
  });
});
