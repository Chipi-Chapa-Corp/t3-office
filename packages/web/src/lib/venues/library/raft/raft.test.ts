import type { Deed } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import { stubBrowser } from "../../../physics/testing/realModels.ts";
import { CAST, lineNow, PULL } from "./line.ts";
import RAFT from "./place.ts";
import { drift, islandNear, REACHES_SEEN, shoreAt, SIDES, STEERS } from "./river.ts";

const told = (what: string, at: number): Deed => ({ who: "you", what, at: at * 1000 });
const seconds = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the river", () => {
  it("never runs the raft into an island or a bank, whatever is steered", () => {
    for (const deeds of [[], [told(STEERS.left, 0)], [told(STEERS.right, 0)], [told(STEERS.left, 0), told(STEERS.right, 900)]]) {
      for (const clock of seconds(1000, 900)) {
        const aside = drift(clock, deeds);
        if (Math.abs(islandNear(clock).ahead) < 12) expect(Math.abs(aside)).toBeGreaterThan(7);
        for (const side of SIDES) {
          for (let slot = 0; slot < REACHES_SEEN; slot += 1) {
            const { at } = shoreAt(clock, side, slot);
            if (Math.abs(at[2]) < 12) expect(side * (at[0] - aside)).toBeGreaterThan(7);
          }
        }
      }
    }
  });

  it("carries every stretch of the bank past without a jump while it can be seen", () => {
    for (const clock of seconds(5000, 300)) {
      for (let slot = 0; slot < REACHES_SEEN; slot += 1) {
        const [now, next] = [shoreAt(clock, 1, slot), shoreAt(clock + 1, 1, slot)];
        if (next.at[2] < now.at[2]) expect(now.at[2]).toBeGreaterThan(50);
        else expect(next.bank).toBe(now.bank);
      }
    }
  });
});

describe("the fishing line", () => {
  it("gives a fish only to whoever pulls while it bites", () => {
    const cast = told(CAST, 100);
    const bite = seconds(1000, 400).map((tenth) => tenth / 10).find((clock) => lineNow([cast], clock).state === "biting")!;
    expect(lineNow([cast, told(PULL, bite - 1)], bite).state).toBe("resting");
    expect(lineNow([cast, told(PULL, bite + 0.5)], bite + 1).state).toBe("caught");
    expect(lineNow([cast, told(PULL, bite + 0.5)], bite + 60).state).toBe("resting");
    expect(lineNow([cast], bite + 20).state).toBe("resting");
  });
});

describe("the raft", () => {
  it("keeps you aboard, and lets you steer and fish", () => {
    const night = new Rehearsal(RAFT, "raft");
    for (const [across, out] of [[9, 0], [-9, 0], [0, 9], [0, -9]] as const) {
      expect(night.walk(across, out)).toBe(false);
      expect(Math.hypot(night.at[0], night.at[2])).toBeLessThan(4);
      night.walk(across > 0 ? 1 : -1, 0);
    }
    night.walk(0.9, -1.9);
    night.press("Cast the line");
    for (let i = 0; i < 40 && !night.verbs.includes("Pull!"); i += 1) night.wait(1);
    night.press("Pull!");
    const back = night.verbs.find((verb) => / back$/.test(verb))!;
    night.press(back);
    expect(night.verbs).toContain("Cast the line");
  });
});
