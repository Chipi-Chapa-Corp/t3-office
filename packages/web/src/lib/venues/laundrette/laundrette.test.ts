import { Color } from "three";
import { describe, expect, it } from "vitest";
import { DYES, dyedTogether } from "./dye.ts";
import { CYCLE, drumAngle, foamAt, phaseAt, pressAt, rattleAt } from "./washCycle.ts";

const STEP = 1 / 60;
const moments = Array.from({ length: Math.ceil((CYCLE.end + 2) / STEP) }, (_, i) => i * STEP);

describe("a wash", () => {
  it("turns the drum without a jump and leaves it still at the end", () => {
    for (const at of moments) expect(Math.abs(drumAngle(at + STEP) - drumAngle(at))).toBeLessThan(0.3);
    expect(drumAngle(CYCLE.end + 60)).toBe(drumAngle(CYCLE.end));
    expect(phaseAt(CYCLE.end + 60)).toBe("done");
  });

  it("rocks both ways while washing and turns one way while spinning", () => {
    const turns = (from: number, to: number) => moments.filter((at) => at > from && at < to).map((at) => Math.sign(drumAngle(at + STEP) - drumAngle(at)));
    expect(new Set(turns(CYCLE.fill, CYCLE.wash))).toEqual(new Set([1, -1]));
    expect(new Set(turns(CYCLE.rinse + STEP, CYCLE.end - STEP))).toEqual(new Set([1]));
  });

  it("has neither foam nor a rattle nor pressed clothes once it is done", () => {
    for (const at of [0, CYCLE.end, CYCLE.end + 5]) expect([foamAt(at, 1), rattleAt(at), pressAt(at)]).toEqual([0, 0, 0]);
    expect(Math.max(...moments.map((at) => foamAt(at, 1)))).toBe(1);
  });
});

describe("the dye", () => {
  const isClose = (a: Color, b: Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 0.02;

  it("keeps whites white among whites and colours true among their own", () => {
    expect(isClose(dyedTogether([0, 0, 0]), new Color(DYES[0]))).toBe(true);
    for (let dye = 1; dye < DYES.length; dye += 1) expect(isClose(dyedTogether([dye, dye]), new Color(DYES[dye]))).toBe(true);
  });

  it("turns whites pink with one red sock, whatever the order", () => {
    const pink = dyedTogether([0, 0, 0, 1]);
    expect(pink.r).toBeGreaterThan(pink.g * 1.15);
    expect(isClose(pink, dyedTogether([1, 0, 0, 0]))).toBe(true);
  });

  it("makes green of blue and yellow", () => {
    const green = dyedTogether([6, 3]);
    expect(green.g).toBeGreaterThan(green.r);
    expect(green.g).toBeGreaterThan(green.b);
  });
});
