import { describe, expect, it } from "vitest";
import { type Fitted, fit, goingOf, layTray, NOTHING_FITTED, readMovement, SPOTS, type Tray, writeMovement } from "./movement.ts";

const TRAYS = Array.from({ length: 300 }, (_, seed) => layTray(seed));

function everyWay(tray: Tray): Fitted[] {
  return SPOTS.reduce<Fitted[]>((ways, spot) => ways.flatMap((fitted) => tray.teeth.flatMap((_, gear) => {
    const isTaken = Object.values(fitted).includes(gear);
    return isTaken ? [] : (fit(tray, fitted, spot, gear) ?? []);
  })), [NOTHING_FITTED]);
}

const teethIn = ({ teeth }: Tray, fitted: Fitted) => SPOTS.map((spot) => teeth[fitted[spot]!]!);

describe("a movement with four empty places", () => {
  it("has one answer in every tray: two pairs of gears, whichever of them comes first", () => {
    for (const tray of TRAYS.slice(0, 60)) {
      const right = everyWay(tray).filter((fitted) => goingOf(tray, fitted).isRight).map((fitted) => teethIn(tray, fitted));
      expect(right).toHaveLength(2);
      const [[a, b, c, d], other] = right as [number[], number[]];
      expect(other).toEqual([c, d, a, b]);
      expect((b! * d!) / (a! * c!)).toBe(12);
    }
  });

  it("can also be put together so that it runs, but shows the wrong time", () => {
    for (const tray of TRAYS.slice(0, 60)) {
      const wrong = everyWay(tray).map((fitted) => goingOf(tray, fitted)).filter(({ hour, isRight }) => hour !== 0 && !isRight);
      expect(wrong.length).toBeGreaterThan(4);
      for (const { hour } of wrong) expect(Math.abs(hour * 12 - 1)).toBeGreaterThan(0.1);
    }
  });

  it("does not take a gear that is too big for its neighbour, and leaves a gap beside one that is too small", () => {
    const tray: Tray = { seed: 0, between: 60, teeth: [15, 45, 12, 48, 20, 40] };
    const started = fit(tray, NOTHING_FITTED, "cannon", 0)!;
    expect(fit(tray, started, "minute", 3)).toBeNull();
    expect(goingOf(tray, fit(tray, started, "minute", 5)!)).toEqual({ side: 0, hour: 0, isRight: false });
    const turning = fit(tray, started, "minute", 1)!;
    expect(goingOf(tray, turning)).toMatchObject({ side: -1 / 3, hour: 0 });
    const done = fit(tray, fit(tray, turning, "pinion", 2)!, "hour", 3)!;
    expect(goingOf(tray, done).isRight).toBe(true);
    expect(goingOf(tray, fit(tray, done, "minute", null)!)).toEqual({ side: 0, hour: 0, isRight: false });
  });

  it("moves a gear instead of doubling it", () => {
    const tray = TRAYS[3]!;
    const moved = fit(tray, fit(tray, NOTHING_FITTED, "cannon", 2)!, "hour", 2)!;
    expect(moved).toEqual({ ...NOTHING_FITTED, hour: 2 });
  });

  it("fits into the note everybody reads", () => {
    for (const tray of TRAYS) {
      const fitted = fit(tray, NOTHING_FITTED, "pinion", tray.seed % tray.teeth.length)!;
      const note = writeMovement(tray, fitted);
      expect(note).toMatch(/^[-0-9a-z]{5,12}$/);
      expect(readMovement(note)).toEqual({ tray, fitted });
    }
  });
});
