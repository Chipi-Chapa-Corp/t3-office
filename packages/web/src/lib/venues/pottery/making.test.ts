import { describe, expect, it } from "vitest";
import { LUMP_OF_CLAY } from "./clay.ts";
import { FIRING, isStillChanging, noteDipped, noteFired, noteThrown, potOf } from "./making.ts";
import { formOf } from "./potter.ts";
import { type Pot, turnPot } from "./pot.ts";

const LATER = 10 * 60_000;
const DIP = { glaze: 1, from: 0.5, to: 1 };
const HISTORY = [
  { what: noteThrown(formOf(2)), at: 1_000 },
  { what: noteDipped({ glaze: 0, from: 0, to: 1 }), at: 40_000 },
  { what: noteDipped(DIP), at: 50_000 },
  { what: noteFired(777), at: 60_000 },
];
function colours(pot: Pot): Set<string> {
  const { tone } = turnPot(pot);
  return new Set(Array.from({ length: tone.length / 4 }, (_, i) => tone.slice(i * 4, i * 4 + 3).join()));
}

describe("the life of a pot", () => {
  it("is nothing until somebody throws it, then wet, then dry, then glazed, then fired", () => {
    expect(potOf([], LATER)).toBeNull();
    expect(potOf(HISTORY.slice(0, 1), 2_000)).toMatchObject({ state: "wet", dips: [], heat: 0 });
    expect(potOf(HISTORY.slice(0, 1), LATER)).toMatchObject({ state: "dry" });
    expect(potOf(HISTORY.slice(0, 3), 55_000)?.dips.map(({ glaze }) => glaze)).toEqual([0, 1]);
    expect(potOf(HISTORY, 60_000 + LATER)).toMatchObject({ state: "fired", heat: 0, seed: 777 });
  });

  it("glows in the fire and cools down outside it", () => {
    const heatAt = (ms: number) => potOf(HISTORY, 60_000 + ms)!.heat;
    expect(heatAt(FIRING / 2)).toBe(1);
    expect(heatAt(FIRING + 5_000)).toBeLessThan(1);
    expect(heatAt(FIRING + 5_000)).toBeGreaterThan(heatAt(FIRING + 15_000));
    expect(isStillChanging(HISTORY, 60_000 + FIRING + 5_000)).toBe(true);
    expect(isStillChanging(HISTORY, 60_000 + LATER)).toBe(false);
  });

  it("does not take glaze any more once it is fired", () => {
    const late = [...HISTORY, { what: noteDipped({ glaze: 4, from: 0, to: 1 }), at: 90_000 }];
    expect(potOf(late, LATER)?.dips).toHaveLength(2);
  });

  it("fits into the notes the server keeps", () => {
    for (const { what } of HISTORY) expect(what).toMatch(/^[0-9a-z]{1,48}$/);
  });

  it("has every point where its shape says, inside a hand's reach, for any clay", () => {
    for (const clay of [LUMP_OF_CLAY, ...[0, 1, 2, 3, 4, 5].map(formOf)]) {
      const { position, normal, index } = turnPot({ clay, dips: [DIP], state: "fired", heat: 0, seed: 3 });
      const highest = Math.max(...Array.from({ length: position.length / 4 }, (_, i) => position[i * 4 + 1]!));
      expect(highest).toBeGreaterThan(0);
      expect(Math.max(...index)).toBeLessThan(position.length / 4);
      const lengths = Array.from({ length: normal.length / 4 }, (_, i) => Math.hypot(normal[i * 4]!, normal[i * 4 + 1]!, normal[i * 4 + 2]!));
      expect(Math.min(...lengths)).toBeGreaterThan(120);
    }
    expect(colours(potOf(HISTORY, LATER)!).size).toBeGreaterThan(20);
  });
});
