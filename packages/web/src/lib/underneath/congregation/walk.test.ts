import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { ANSWER, TEMPO } from "../motif.ts";
import { officeAt } from "./chant.ts";
import { HALL, HOOKS, LAMPS, MUSIC_STAND, PEDAL, STAIR } from "./hall.ts";
import { MODELS } from "./models.ts";
import { PEDALS } from "./organ.ts";
import place from "./place.ts";

const officeNow = ({ clock }: Rehearsal) => officeAt((clock * TEMPO) / 60);

function comeDown(isRobed: boolean): Rehearsal {
  const rehearsal = new Rehearsal(place, "party1");
  if (isRobed) {
    rehearsal.walk(HOOKS[2]![0], -1);
    rehearsal.press("Put on a robe");
  }
  rehearsal.walk(0, -3);
  rehearsal.walk(0, STAIR.foot + 0.1);
  return rehearsal;
}

function crossInTime(rehearsal: Rehearsal, across: number, out: number): boolean {
  for (let phrases = 0; phrases < 12; phrases += 1) {
    while (officeNow(rehearsal) !== "walk") rehearsal.wait(0.05);
    if (rehearsal.walk(across, out, () => officeNow(rehearsal) !== "walk")) return true;
  }
  return false;
}

const treadOn = (rehearsal: Rehearsal, pedal: number) => {
  rehearsal.walk(PEDAL.across[pedal]!, PEDAL.out + 1.3);
  rehearsal.walk(PEDAL.across[pedal]!, PEDAL.out);
  rehearsal.walk(PEDAL.across[pedal]!, PEDAL.out + 1.3);
};

describe("the congregation on foot", () => {
  it("lets whoever wears a robe and keeps time reach the organ, answer it, and go to work", () => {
    const rehearsal = comeDown(true);
    expect(rehearsal.at[1]).toBeCloseTo(HALL.floor, 0);
    expect(crossInTime(rehearsal, 0, -88)).toBe(true);
    rehearsal.walk(0, PEDAL.out + 1.5);
    treadOn(rehearsal, 3);
    for (const { midi } of ANSWER) treadOn(rehearsal, PEDALS.indexOf(midi));
    rehearsal.wait(3);
    rehearsal.walk(MUSIC_STAND[0], MUSIC_STAND[2] + 0.8);
    rehearsal.press("Take the slip");
    rehearsal.wait(3);
    rehearsal.walk(0, HALL.far + 2.8);
    rehearsal.walk(0, HALL.far - 4, () => rehearsal.wentTo !== null);
    expect(rehearsal.wentTo).toBe("shift");
    expect([...rehearsal.models].filter((asset) => !(asset in MODELS))).toEqual([]);
  });

  it.each([["runs", true], ["comes without a robe", false]] as const)("puts whoever %s back at the last lamp", (_, isRobed) => {
    const rehearsal = comeDown(isRobed);
    let isBack = false;
    rehearsal.walk(0, -88, () => {
      const [, , out] = rehearsal.at;
      isBack ||= rehearsal.sung.get("hum") === 0;
      return isBack && LAMPS.some((lamp) => Math.abs(lamp.out - out) < 0.2) && rehearsal.sung.get("hum") !== 0;
    });
    expect(isBack).toBe(true);
    expect(rehearsal.at[2]).toBeGreaterThan(LAMPS[2].out - 1);
  });

  it("keeps the door of the organ shut until the slip is taken", () => {
    const rehearsal = comeDown(true);
    crossInTime(rehearsal, 0, -88);
    rehearsal.walk(MUSIC_STAND[0], MUSIC_STAND[2] + 0.8);
    expect(rehearsal.verbs).not.toContain("Take the slip");
    expect(rehearsal.walk(0, HALL.far - 2)).toBe(false);
  });
});
