import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { carries, type Spot } from "./shadows.ts";
import { GATE_AT } from "./townSquares.ts";
import { type Isle, isleAt, ISLES, readMoon, shadowsUnder, TOWERS, WINCHES, type WinchName } from "./townPlan.ts";

const TURN_TAKES = 0.4;
const towerNames = Object.keys(TOWERS) as (keyof typeof TOWERS)[];
const spotOf = ({ at }: Rehearsal): Spot => [at[0], at[2]];
const moonOf = (rehearsal: Rehearsal) => readMoon(rehearsal.log, rehearsal.clock);

function wind(rehearsal: Rehearsal, winch: WinchName, to: number): void {
  const [across, out] = WINCHES[winch].at;
  rehearsal.walk(across, out + 1.15);
  while (moonOf(rehearsal) < to) {
    rehearsal.press("Wind");
    rehearsal.wait(TURN_TAKES);
  }
  rehearsal.wait(1.5);
}

function follow(rehearsal: Rehearsal, over: keyof typeof TOWERS, isThere: () => boolean): boolean {
  const { at, round } = TOWERS[over];
  const shadowNow = () => shadowsUnder(moonOf(rehearsal))[towerNames.indexOf(over)]!;
  const { turn } = shadowNow();
  const [across, out] = spotOf(rehearsal);
  const aside = Math.sign((across - at[0]) * Math.cos(turn) - (out - at[1]) * Math.sin(turn)) * (round + 0.75);
  rehearsal.walk(at[0] + Math.cos(turn) * aside, at[1] - Math.sin(turn) * aside);
  for (let away = 1.1; !isThere() && away < shadowNow().long + 0.6; away += 0.4) {
    const now = shadowNow();
    rehearsal.walk(at[0] + Math.sin(now.turn) * away, at[1] + Math.cos(now.turn) * away);
  }
  return isThere();
}

const cross = (rehearsal: Rehearsal, over: keyof typeof TOWERS, to: Isle): boolean => follow(rehearsal, over, () => isleAt(spotOf(rehearsal)) === to);

describe("the town below on foot", () => {
  it("is crossed on the shadows of its towers, from the railway to the archive", () => {
    const rehearsal = new Rehearsal(place, "party1");
    wind(rehearsal, "station", WINCHES.station.winds - 4);
    expect(cross(rehearsal, "clock", "market")).toBe(true);
    wind(rehearsal, "market", 170);
    expect(cross(rehearsal, "chimney", "church")).toBe(true);
    rehearsal.walk(WINCHES.church.at[0], WINCHES.church.at[1] + 1.15);
    rehearsal.press("Let go");
    rehearsal.wait(4);
    wind(rehearsal, "church", 40);
    expect(cross(rehearsal, "steeple", "gate")).toBe(true);
    rehearsal.walk(GATE_AT[0], GATE_AT[1] + 2);
    rehearsal.wait(3);
    rehearsal.walk(GATE_AT[0], GATE_AT[1] - 0.8, () => rehearsal.isLeft || rehearsal.wentTo !== null);
    expect(rehearsal.wentTo === "archive" || rehearsal.isLeft).toBe(true);
    expect([...rehearsal.models].filter((asset) => !(asset in MODELS))).toEqual([]);
  });

  it("swallows whoever steps off the edge and wakes them on the isle they came from", () => {
    const rehearsal = new Rehearsal(place, "party1");
    rehearsal.walk(-5.4, 0.4);
    rehearsal.wait(0.6);
    expect(rehearsal.at[1]).toBeLessThan(-1);
    rehearsal.wait(2);
    expect(rehearsal.at[1]).toBe(0);
    expect(isleAt(spotOf(rehearsal))).toBe("station");
  });

  it("lets nobody be carried by a shadow that has moved on", () => {
    const rehearsal = new Rehearsal(place, "party1");
    wind(rehearsal, "station", WINCHES.station.winds - 4);
    expect(follow(rehearsal, "clock", () => spotOf(rehearsal)[1] < -2)).toBe(true);
    expect(carries(shadowsUnder(moonOf(rehearsal))[0]!, spotOf(rehearsal))).toBe(true);
    rehearsal.wait(20);
    expect(isleAt(spotOf(rehearsal))).toBe("station");
  });

  it("starts nobody inside a wall", () => {
    const { arrivals, walls } = place.furnish();
    for (const { at: [across, , out] } of Object.values(arrivals)) {
      expect(walls.filter(({ from, to }) => across > from[0] - 0.35 && across < to[0] + 0.35 && out > from[2] - 0.35 && out < to[2] + 0.35)).toEqual([]);
      expect(isleAt([across, out])).not.toBeNull();
    }
    expect(Object.keys(ISLES).every((isle) => isle in arrivals)).toBe(true);
  });
});
