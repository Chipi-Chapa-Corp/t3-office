import { describe, expect, it } from "vitest";
import { heightOf, LUMP_OF_CLAY } from "./clay.ts";
import { formOf } from "./potter.ts";
import { followWork, pressingOf, readWork, writeWork } from "./wheelWork.ts";

const START = { clay: LUMP_OF_CLAY, level: 0.5, pressure: 0 };
const DONE = { clay: formOf(1), level: 1, pressure: 0.4 };

describe("a wheel others watch", () => {
  it("fits on a bench and says where the hands are", () => {
    const text = writeWork(DONE);
    expect(text).toMatch(/^[0-9a-z]{19}$/);
    expect(readWork(text).level).toBe(1);
    expect(readWork(text).pressure).toBeCloseTo(0.4, 1);
  });

  it("moves smoothly to what was told and arrives within half a second", () => {
    let shown = readWork(writeWork(START));
    const told = readWork(writeWork(DONE));
    const heights = Array.from({ length: 36 }, () => heightOf((shown = followWork(shown, told, 1 / 60)).clay));
    heights.forEach((height, i) => expect(Math.abs(height - (heights[i - 1] ?? heightOf(START.clay)))).toBeLessThan(0.05));
    expect(heights.at(-1)).toBeCloseTo(heightOf(told.clay), 1);
  });

  it("is worked with letters or arrows, and opposite keys cancel out", () => {
    expect(pressingOf(new Set(["KeyW", "KeyA"]))).toEqual({ up: 1, out: -1 });
    expect(pressingOf(new Set(["ArrowDown", "ArrowRight"]))).toEqual({ up: -1, out: 1 });
    expect(pressingOf(new Set(["KeyW", "ArrowUp", "KeyA", "KeyD"]))).toEqual({ up: 1, out: 0 });
    expect(pressingOf(new Set())).toEqual({ up: 0, out: 0 });
  });
});
