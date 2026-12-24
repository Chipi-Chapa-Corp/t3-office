import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import ISHMAEL from "./place.ts";
import { COMPANION, DECK, HELM, MASTS, NEST } from "./ship.ts";
import { ROUND } from "./watch.ts";

const aboard = () => new Rehearsal(ISHMAEL, "ishmael");
const BLOWS = "There she blows!";

describe("the deck at night", () => {
  it("lets you walk round it, and never over the rail", () => {
    const night = aboard();
    for (const [across, out] of [[3.2, 4], [3, -0.6], [-3, -0.6], [-3, -5], [-3, 6], [-2.5, 12], [0, 12]] as const) expect(night.walk(across, out)).toBe(true);
    for (const [across, out] of [[-9, 3], [9, 3], [0, 20], [-6, -12], [6, -12]] as const) {
      night.walk(across > 0 ? 3 : -3, out > 0 ? 3 : -5);
      expect(night.walk(across, out)).toBe(false);
      expect(Math.abs(night.at[0])).toBeLessThan(DECK.half);
      expect(Math.abs(night.at[2])).toBeLessThan(DECK.stern);
      expect(night.at[1]).toBe(0);
    }
  });

  it("offers the call only while the whale is in sight, and brings it once", () => {
    const night = aboard();
    night.walk(-3.4, 2);
    for (let i = 0; i < ROUND && !night.verbs.includes(BLOWS); i += 1) night.wait(1);
    night.press(BLOWS);
    expect(night.verbs).not.toContain(BLOWS);
    night.wait(20);
    expect(night.sung.get("whale")).toBe(1);
    expect(night.log).toHaveLength(1);
  });

  it("has a way up to the nest, down again and home", () => {
    const night = aboard();
    night.walk(-3.3, 3);
    night.walk(-3.3, MASTS[1]);
    night.press("Climb to the crow’s nest");
    expect(night.at[1]).toBeCloseTo(NEST.up);
    expect(night.walk(4, NEST.out)).toBe(false);
    expect(night.at[1]).toBeCloseTo(NEST.up);
    night.press("Climb down");
    expect(night.at[1]).toBe(0);
    night.walk(-1.6, HELM);
    night.walk(-1.8, 7);
    night.walk(-0.9, COMPANION.at - COMPANION.out - 0.45);
    night.press("Close the book");
    expect(night.isLeft).toBe(true);
  });
});
