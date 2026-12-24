import { describe, expect, it } from "vitest";
import { Carver } from "./carver.ts";

const STEEL = 0x8a8f98;

function reachOf(draw: (a: Carver) => void): { readonly left: number; readonly right: number; readonly corners: number } {
  const a = new Carver(1, 0);
  a.mirrored(() => draw(a));
  const { position } = a.build();
  const across = Array.from({ length: position.length / 4 }, (_, i) => position[i * 4]!);
  return { left: Math.max(...across), right: -Math.min(...across), corners: across.length };
}

describe("a mirrored piece", () => {
  it.each([
    ["stands beside the middle", 0.2],
    ["begins right in the middle", 0],
  ])("reaches as far to both sides when it %s", (_, from) => {
    const { left, right } = reachOf((a) => a.tube([[from, 0, 0], [0.3, 0, 0.3], [0.6, 0, 0.2]], 0.03, STEEL));
    expect(left).toBeGreaterThan(0);
    expect(right).toBe(left);
  });

  it("is carved once when it lies evenly across the middle", () => {
    const draw = (a: Carver) => a.box([1, 0.2, 0.2], [0, 0, 0], STEEL);
    const once = new Carver(1, 0);
    draw(once);
    expect(reachOf(draw).corners).toBe(once.build().position.length / 4);
  });
});
