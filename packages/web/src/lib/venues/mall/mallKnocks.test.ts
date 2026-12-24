import type { Bench } from "@t3-office/protocol";
import { beforeEach, describe, expect, it } from "vitest";
import type { Deed, Piece } from "../venue.ts";
import { answerKnocks, SHUT } from "./mallKnocks.ts";
import { UNITS } from "./mallPlan.ts";

const FRAME = 1 / 60;
const notes = new Map<string, Bench>();
let [now, sounds] = [0, 0];
let deeds: Deed[] = [];
let shown: Record<string, Piece> = {};
let step: (clock: number) => void;

function runTo(until: number, watch: () => void = () => undefined): void {
  for (; now < until; now += FRAME) {
    deeds = [];
    step(now);
    watch();
  }
}

const press = (verb: string, shutter: number) => deeds.filter((deed) => deed.verb === verb)[shutter]!.press();

beforeEach(() => {
  notes.clear();
  [now, sounds, shown] = [100, 0, { ...SHUT }];
  step = answerKnocks({
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: "somebody", at: now * 1000 }) },
    move: (part, piece) => void (shown[part] = piece),
    show: () => undefined,
    play: () => void (sounds += 1),
    offer: (deed) => void deeds.push(deed),
  });
  runTo(101);
});

describe("a closed shop of the shopping centre", () => {
  it("has a shutter to rattle and a letter slot to look through at every door", () => {
    expect(deeds).toHaveLength(UNITS.length * 2);
  });

  it("shakes under a hand, is heard once, and hangs again exactly as before", () => {
    press("Rattle the shutter", 3);
    let furthest = 0;
    runTo(now + 1, () => (furthest = Math.max(furthest, Math.abs(shown.shutter_3!.at[0] - SHUT.shutter_3!.at[0]))));
    expect(furthest).toBeGreaterThan(0.008);
    expect(sounds).toBe(1);
    runTo(now + 5);
    expect(shown).toEqual(SHUT);
  });

  it("looks back at whoever lifts the flap, blinks, and shuts it again", () => {
    press("Peek through the letter slot", 0);
    const heights: number[] = [];
    runTo(now + 1.2);
    expect(shown.flap_0!.pitch).toBeLessThan(-1);
    expect(deeds.filter(({ verb }) => verb.startsWith("Peek"))).toHaveLength(UNITS.length - 1);
    runTo(now + 1.8, () => heights.push(shown.eyes_0!.scale![1]));
    expect(Math.max(...heights)).toBe(1);
    expect(Math.min(...heights)).toBeLessThan(0.3);
    runTo(now + 4);
    expect(shown.eyes_0!.scale).toEqual([0, 0, 0]);
    expect([shown, sounds]).toEqual([SHUT, 2]);
  });

  it("is frightened by a rattle while it looks", () => {
    press("Peek through the letter slot", 0);
    runTo(now + 1.5);
    press("Rattle the shutter", 0);
    runTo(now + 0.1);
    expect(shown.eyes_0!.scale![0]).toBe(0);
  });
});
