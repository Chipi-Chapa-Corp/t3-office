import { describe, expect, it } from "vitest";
import { specOf } from "../../things/catalog.ts";
import { carveOnApproach } from "../../world/workshop.ts";
import { heightOf, LUMP_OF_CLAY } from "./clay.ts";
import { FIRING, lookOfPot, namePot, noteDipped, noteFired, noteThrown, potOf, SEEDS, titleOfPot } from "./making.ts";
import { type Pot, turnPot } from "./pot.ts";
import { formOf } from "./potter.ts";

const LATER = 10 * 60_000;
const DIP = { glaze: 1, from: 0.5, to: 1 };
const ID = namePot(formOf(2), 777);
const THROWN = [{ what: noteThrown("Андрій the 1st potter"), at: 1_000 }];
const DIPPED = [...THROWN, { what: noteDipped({ glaze: 0, from: 0, to: 1 }), at: 40_000 }, { what: noteDipped(DIP), at: 50_000 }];
const FIRED = [{ what: noteFired(DIPPED), at: 60_000 }];
const seen = (made: Parameters<typeof lookOfPot>[1], now: number) => potOf(lookOfPot(ID, made, now).asset);

function colours(pot: Pot): Set<string> {
  const { tone } = turnPot(pot);
  return new Set(Array.from({ length: tone.length / 4 }, (_, i) => tone.slice(i * 4, i * 4 + 3).join()));
}

describe("the life of a pot", () => {
  it("is wet, then dry, then glazed, then fired, and says when it changes by itself", () => {
    expect(seen(THROWN, 2_000)).toMatchObject({ state: "wet", dips: [] });
    expect(seen(THROWN, lookOfPot(ID, THROWN, 2_000).changesAt)).toMatchObject({ state: "dry" });
    expect(seen(DIPPED, 55_000)).toMatchObject({ state: "dry", dips: [{ glaze: 0 }, { glaze: 1 }] });
    expect(seen(FIRED, 60_000 + FIRING - 1)).toMatchObject({ state: "dry" });
    expect(seen(FIRED, 60_000 + LATER)).toMatchObject({ state: "fired", seed: 777, dips: [{ glaze: 0 }, { glaze: 1 }] });
  });

  it("is a finished pot of the shop when nobody made it", () => {
    expect(seen([], LATER)).toMatchObject({ state: "fired" });
    expect(seen([], LATER).dips.length).toBeGreaterThan(0);
  });

  it("belongs to who threw it, before and after the fire, and to nobody in particular when the shop made it", () => {
    expect([THROWN, DIPPED, FIRED].map(titleOfPot)).toEqual(Array(3).fill("Андрій the 1's pot"));
    expect(titleOfPot([])).toBe("Pot");
  });

  it("fits into the names and notes the server keeps", () => {
    for (const seed of [0, SEEDS - 1]) expect(namePot(formOf(1), seed)).toMatch(/^[a-z_]+:[a-z0-9_-]{1,64}$/);
    const thrice = [...THROWN, ...[0, 1, 2].map(() => ({ what: noteDipped(DIP), at: 40_000 }))];
    for (const { what } of [...DIPPED, ...FIRED, { what: noteFired(thrice) }]) expect(what).toMatch(/^[0-9a-z]{1,48}$/);
  });

  it("is carved by the name of its look and fits the hands by its shape", () => {
    const { asset } = lookOfPot(ID, FIRED, LATER);
    const [[name, geometry]] = carveOnApproach([asset]) as [[string, ReturnType<typeof turnPot>]];
    expect(name).toBe(asset);
    expect(geometry.index.length).toBeGreaterThan(0);
    const { body } = specOf(ID)!;
    expect(body.type === "rigid" && body.size[1]).toBeCloseTo(heightOf(formOf(2)), 2);
  });

  it("has every point where its shape says, for any clay", () => {
    for (const clay of [LUMP_OF_CLAY, ...[0, 1, 2, 3, 4, 5].map(formOf)]) {
      const { position, normal, index } = turnPot({ clay, dips: [DIP], state: "fired", heat: 0, seed: 3 });
      expect(Math.max(...index)).toBeLessThan(position.length / 4);
      const lengths = Array.from({ length: normal.length / 4 }, (_, i) => Math.hypot(normal[i * 4]!, normal[i * 4 + 1]!, normal[i * 4 + 2]!));
      expect(Math.min(...lengths)).toBeGreaterThan(120);
    }
    expect(colours(seen(FIRED, LATER)).size).toBeGreaterThan(20);
  });
});
