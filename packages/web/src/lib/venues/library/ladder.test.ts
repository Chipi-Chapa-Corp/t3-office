import { describe, expect, it } from "vitest";
import { ladderNow, pushedTo } from "./ladder.ts";
import { RAIL, SECRET } from "./rotunda.ts";

const pushed = (work: string) => ({ id: "ladder", by: "ann", at: 1_000_000, work });
const after = (work: string, seconds: number) => ladderNow(pushed(work), 1000 + seconds);

describe("the ladder", () => {
  it("waits at the first shelf until somebody pushes it, whatever a note says", () => {
    for (const note of [null, pushed(""), pushed("nonsense")]) expect(ladderNow(note, 5000)).toEqual({ stop: RAIL.from, at: RAIL.from, opened: 0 });
  });

  it("can be pushed along its whole rail, one hand further, and never beyond", () => {
    let stop: number = RAIL.from;
    for (let i = 0; i < 30; i += 1) stop = pushedTo(stop, 1);
    expect(stop).toBe(SECRET);
    for (let i = 0; i < 30; i += 1) stop = pushedTo(stop, -1);
    expect(stop).toBe(RAIL.from);
  });

  it("opens the shelf only behind the end of the rail, leaves the way free, and closes it by itself", () => {
    expect(after(`8>${RAIL.to}`, 10).opened).toBe(0);
    expect(after(`${RAIL.to}>${SECRET}`, 0).opened).toBe(0);
    expect(after(`${RAIL.to}>${SECRET}`, 10)).toEqual({ stop: SECRET, at: RAIL.to, opened: 1 });
    expect(after(`${RAIL.to}>${SECRET}`, 60)).toEqual({ stop: RAIL.to, at: RAIL.to, opened: 0 });
  });

  it("never jumps", () => {
    const seconds = Array.from({ length: 3000 }, (_, i) => i / 50);
    const seen = seconds.map((second) => after(`${RAIL.to}>${SECRET}`, second));
    for (const [i, { at, opened }] of seen.entries()) {
      expect(Math.abs(at - (seen[i - 1]?.at ?? at))).toBeLessThan(0.06);
      expect(Math.abs(opened - (seen[i - 1]?.opened ?? opened))).toBeLessThan(0.06);
    }
  });
});
