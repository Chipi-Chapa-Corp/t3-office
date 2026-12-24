import { describe, expect, it } from "vitest";
import type { Spot } from "./shadows.ts";
import { creep, holds, type Isle, isleAt, ISLES, MOON, shadowsUnder, WINCHES } from "./townPlan.ts";

const CELL = 0.4;
const PACE = 3;
const WINDINGS = 6;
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
      if (!held.has(to)) held.set(to, holds(spotOf(to), shadows));
      if (held.get(to)) next.add(to);
    }
    here = next;
    for (const cell of here) isles.add(isleAt(spotOf(cell)) ?? "station");
    if (moon === MOON.rests) return isles;
  }
}

const everReached = (from: keyof typeof WINCHES): ReadonlySet<Isle> => new Set(Array.from({ length: WINDINGS }, (_, i) => MOON.rests + ((WINCHES[from].winds - MOON.rests) * (i + 1)) / WINDINGS).flatMap((wound) => [...reachedFrom(WINCHES[from].at, wound)]));

describe("the town below", () => {
  it("lets nobody leave the station while the moon rests", () => {
    expect([...reachedFrom(WINCHES.station.at, MOON.rests)]).toEqual(["station"]);
  });

  it("is crossed from the station to the market on the shadow of the clock, and no further", () => {
    expect([...everReached("station")].toSorted()).toEqual(["market", "station"]);
  });

  it("leads from the market by way of the church to the gate", () => {
    const reached = everReached("market");
    expect(reached.has("church")).toBe(true);
    expect(reached.has("gate")).toBe(true);
  });

  it("has every winch on an isle of its own", () => {
    for (const [name, { at }] of Object.entries(WINCHES)) expect(isleAt(at)).toBe(name);
    expect(Object.keys(ISLES)).toHaveLength(4);
  });
});
