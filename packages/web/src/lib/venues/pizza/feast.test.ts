import { describe, expect, it } from "vitest";
import { danceBetween, type Feast, feastAt, readFeast, writeFeast } from "./feast.ts";
import { SLICES } from "./pie.ts";

const FEAST: Feast = { count: 3, eaten: 0, since: 1000 };
const at = (seconds: number, eaten = 0, sinceBite = Infinity) => feastAt({ ...FEAST, eaten }, FEAST.since + seconds, sinceBite);

describe("the pizza as large as the table", () => {
  it("is the same for somebody who walks in later", () => {
    expect(readFeast(writeFeast({ count: 12, eaten: 5, since: 1735000000.123 }))).toEqual({ count: 12, eaten: 5, since: 1735000000.123 });
  });

  it("lands, is dressed, baked by the roaring oven, and only then eaten", () => {
    expect(at(1.3)).toMatchObject({ landed: 1, sauce: 0, isReady: false });
    expect(at(4.8)).toMatchObject({ sauce: 1, cheese: 1, basil: 1, heat: 0, isReady: false });
    expect(at(7)).toMatchObject({ roar: 1, isReady: false });
    expect(at(13)).toMatchObject({ heat: 1, roar: 0, isReady: true });
  });

  it("gives the table back when the last slice is eaten, or when everybody forgot it", () => {
    expect(at(40, SLICES, 0.3).isThere).toBe(true);
    expect(at(40, SLICES, 3)).toMatchObject({ isThere: false, cleared: 0 });
    expect(at(10_000)).toMatchObject({ isThere: false, isReady: false, cleared: 0, roar: 0 });
  });

  it("is danced to for a minute, not before the fire roars", () => {
    expect(danceBetween(-1, 4)).toEqual([]);
    expect(danceBetween(4, 7).length).toBeGreaterThan(5);
    expect(danceBetween(80, 200)).toEqual([]);
  });
});
