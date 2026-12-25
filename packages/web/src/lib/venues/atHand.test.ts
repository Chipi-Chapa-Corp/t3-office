import { expect, it } from "vitest";
import { findAtHand } from "./atHand.ts";
import type { Deed } from "./venue.ts";

const COUNTER: readonly Deed[] = (
  [
    ["Greet the keeper", [0, 1.5, -1.2]],
    ["Ring the bell", [0.1, 1, -0.5]],
    ["Smell the cheese", [-0.5, 1, -0.6]],
  ] as const
).map(([verb, at]) => ({ verb, at, press: () => undefined }));
const verbFor = (seen: string | null) => findAtHand(COUNTER, { feet: [0, 0, 0], ahead: Math.PI, stoops: 0.3, toWorld: ([x, y, z]) => ({ x: x + 50, y, z }) }, { missOf: ([x]) => (COUNTER.find(({ at }) => at[0] + 50 === x)!.verb === seen ? 0.2 : Infinity) })?.verb;

it("offers what the eye is on across a full counter, and the nearest when it is on nothing", () => {
  for (const { verb } of COUNTER) expect(verbFor(verb)).toBe(verb);
  expect(verbFor(null)).toBe("Ring the bell");
});
