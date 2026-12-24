import { describe, expect, it } from "vitest";
import { DOOR, kilnAt } from "./firing.ts";
import { FIRING } from "./making.ts";

const LIT = { at: 1_000_000 };
const after = (ms: number) => kilnAt(LIT, LIT.at + ms);

describe("the kiln", () => {
  it("stands open and cold until somebody lights it", () => {
    expect(kilnAt(null, 5_000)).toEqual({ door: DOOR.open, fire: 0, isFiring: false });
  });

  it("is shut before it burns, and stays shut until the pots are fired", () => {
    for (let ms = 0; ms < FIRING; ms += 100) if (after(ms).fire > 0) expect(after(ms).door).toBeCloseTo(DOOR.shut);
    expect(after(FIRING / 2).fire).toBeGreaterThan(0.7);
  });

  it("opens while it still glows, then goes out", () => {
    const opened = after(FIRING + 3_000);
    expect(opened).toMatchObject({ door: DOOR.open, isFiring: false });
    expect(opened.fire).toBeGreaterThan(0.4);
    expect(after(FIRING + 60_000).fire).toBe(0);
  });

  it("moves its door without a jump", () => {
    for (let ms = 0; ms < FIRING + 5_000; ms += 16) expect(Math.abs(after(ms + 16).door - after(ms).door)).toBeLessThan(0.05);
  });
});
