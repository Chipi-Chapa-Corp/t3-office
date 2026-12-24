import { describe, expect, it } from "vitest";
import type { Spot } from "./shadows.ts";
import { creep, holds, type Isle, isleAt, ISLES, MOON, NOTCH, readMoon, shadowsUnder, TOWERS, WINCHES, WINDS, type WinchName } from "./townPlan.ts";

const CELL = 0.4;
const PACE = 3;
const BODY = 0.35;
const towers = Object.values(TOWERS);
const isFree = ([x, z]: Spot): boolean => towers.every(({ at, round }) => Math.hypot(x - at[0], z - at[1]) > round + BODY);
const [EAST, NORTH, WIDE, LONG] = [-14, -48, 110, 165] as const;
const spotOf = (cell: number): Spot => [EAST + (cell % WIDE) * CELL, NORTH + Math.floor(cell / WIDE) * CELL];
const cellOf = ([x, z]: Spot): number => Math.round((z - NORTH) / CELL) * WIDE + Math.round((x - EAST) / CELL);
const AROUND = [0, 1, -1, WIDE, -WIDE];

function reachedFrom(start: Spot, wound: number): ReadonlySet<Isle> {
  let here = new Set([cellOf(start)]);
  const isles = new Set<Isle>();
  for (let moon = wound; ; moon = creep(moon, CELL / PACE)) {
    const shadows = shadowsUnder(moon);
    const held = new Map<number, boolean>();
    const next = new Set<number>();
    for (const cell of here) for (const step of AROUND) {
      const to = cell + step;
      if (!held.has(to)) held.set(to, isFree(spotOf(to)) && holds(spotOf(to), shadows));
      if (held.get(to)) next.add(to);
    }
    here = next;
    for (const cell of here) isles.add(isleAt(spotOf(cell)) ?? "station");
    if (moon === MOON.rests) return isles;
  }
}

const everReached = (from: WinchName): ReadonlySet<Isle> => reachedFrom(WINCHES[from].at, WINCHES[from].winds);
const winding = (winch: string, ...seconds: number[]) => seconds.map((at) => ({ what: `${WINDS}${winch}`, at: at * 1000 }));

describe("the town below", () => {
  it("lets nobody leave the station while the moon rests", () => {
    expect([...reachedFrom(WINCHES.station.at, MOON.rests)]).toEqual(["station"]);
  });

  it("is crossed from the station to the market on the shadow of the clock, and no further", () => {
    expect([...everReached("station")].toSorted()).toEqual(["market", "station"]);
  });

  it("leads from the market to the church", () => {
    expect(everReached("market").has("church")).toBe(true);
  });

  it("leads from the church to the gate with the little that its worn winch can wind", () => {
    expect(everReached("church").has("gate")).toBe(true);
  });

  it("has every winch on an isle of its own", () => {
    for (const [name, { at }] of Object.entries(WINCHES)) expect(isleAt(at)).toBe(name);
    expect(Object.keys(ISLES)).toHaveLength(4);
  });

  it("winds the moon by one notch at a press, up to what the chain of that winch gives", () => {
    expect(readMoon([], 50)).toBe(MOON.rests);
    expect(readMoon(winding("station", 100), 100)).toBe(MOON.rests + NOTCH);
    expect(readMoon(winding("station", ...Array.from({ length: 30 }, () => 100)), 100)).toBe(WINCHES.station.winds);
    const high = winding("market", ...Array.from({ length: 30 }, () => 100));
    expect(readMoon([...high, ...winding("station", 100)], 100)).toBe(WINCHES.market.winds);
  });

  it("drops the moon home when the worn winch has to hold more than it can", () => {
    const high = winding("market", ...Array.from({ length: 30 }, () => 100));
    expect(readMoon([...high, ...winding("church", 100)], 100)).toBe(MOON.rests);
    expect(readMoon([...high, ...winding("church", 100, 100)], 100)).toBe(MOON.rests + NOTCH);
  });

  it("lets the moon creep home between the presses and after them", () => {
    const twice = winding("station", 100, 102);
    expect(readMoon(twice, 102)).toBeCloseTo(MOON.rests + NOTCH * 2 - MOON.creeps * 2);
    expect(readMoon(twice, 500)).toBe(MOON.rests);
  });
});
