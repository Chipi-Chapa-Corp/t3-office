import { describe, expect, it } from "vitest";
import { DECK, halfWidthAt, SEA } from "./ship.ts";
import { EYE, ROUND, type Whale, whaleAt } from "./watch.ts";

const LONG = { ahead: 11, behind: 11, thick: 2.3 } as const;
const HULL = SEA - 0.8;

function spine({ at, heading, pitch }: Whale) {
  return Array.from({ length: 12 }, (_, i) => {
    const along = LONG.ahead - (i * (LONG.ahead + LONG.behind)) / 11;
    const flat = along * Math.cos(pitch);
    return [at[0] - Math.sin(heading) * flat, at[1] + along * Math.sin(pitch), at[2] - Math.cos(heading) * flat] as const;
  });
}

const touchesShip = (whale: Whale) =>
  spine(whale).some(([across, up, out]) => up + LONG.thick > HULL && out < DECK.stern && out > DECK.straight - DECK.bow && Math.abs(across) - LONG.thick < halfWidthAt(out));

const times = (from: number, seconds: number) => Array.from({ length: seconds * 4 }, (_, i) => from + i / 4);

describe("the whale round the ship", () => {
  it("never touches the ship, on its round or when it is called at any moment it can be seen", () => {
    for (const clock of times(0, ROUND)) {
      expect(touchesShip(whaleAt(clock, null))).toBe(false);
      if (!whaleAt(clock, null).isInSight) continue;
      expect(times(clock, 46).filter((later) => touchesShip(whaleAt(later, clock)))).toEqual([]);
    }
  });

  it("swims without a jump, also over the start of a round and through a visit", () => {
    const inSight = times(0, ROUND).filter((clock) => whaleAt(clock, null).isInSight);
    for (const calledAt of [inSight[0]!, inSight.at(-1)!]) {
      for (const clock of times(0, ROUND * 2)) {
        const [a, b] = [whaleAt(clock, calledAt), whaleAt(clock + 0.25, calledAt)];
        expect(Math.hypot(...a.at.map((from, axis) => from - b.at[axis]!))).toBeLessThan(2.5);
        expect(Math.cos(a.heading - b.heading)).toBeGreaterThan(0.95);
        expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(0.15);
      }
    }
  });

  it("rises beside the rail with its eye at the height of yours", () => {
    const calledAt = times(0, ROUND).find((clock) => whaleAt(clock, null).isInSight)!;
    const { at, pitch, beside } = whaleAt(calledAt + 20, calledAt);
    expect(beside).toBe(1);
    const height = at[1] + EYE.ahead * Math.sin(pitch) + EYE.up * Math.cos(pitch);
    expect(height).toBeGreaterThan(0.3);
    expect(height).toBeLessThan(1.6);
  });

  it("passes under the hatch and is in sight long enough to be called", () => {
    const [across, up, out] = whaleAt(ROUND * 3, null).at;
    expect(Math.hypot(across, out)).toBeLessThan(0.1);
    expect(up).toBeLessThan(HULL - LONG.thick);
    expect(times(0, ROUND).filter((clock) => whaleAt(clock, null).isInSight).length / 4).toBeGreaterThan(20);
  });
});
