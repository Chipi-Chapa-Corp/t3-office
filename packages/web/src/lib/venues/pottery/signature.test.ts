import { describe, expect, it } from "vitest";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import type { Vec } from "../../world/sculptor.ts";
import { radiusAt } from "./clay.ts";
import { type Pot, turnPot } from "./pot.ts";
import { formOf } from "./potter.ts";
import { lettersOf, readName, signPot, writeName } from "./signature.ts";

const POTS = [0, 1, 2, 3, 4, 5].map((nth): Pot => ({ clay: formOf(nth), dips: [], state: "fired", heat: 0, seed: nth }));
const NAMES = ["Bo", "Zoë", "Chelokot", "Ґалаґан Їжак", "Wolfeschlege", "🦊"];
const toMetres = (value: number) => (value / 32767) * KIT_UNIT;

describe("the name under a pot", () => {
  it("is kept as it is written, except for what does not fit", () => {
    expect(["Ann", "Андрій", "  Zoë 2 "].map((name) => readName(writeName(name)))).toEqual(["Ann", "Андрій", "Zoë 2"]);
    expect(readName(writeName("🦊 Fox"))).toBe(" Fox");
    expect(readName(writeName("x".repeat(40)))).toHaveLength(12);
  });

  it("is scratched in letters everybody can carve, and with a cross when there are none", () => {
    expect(["Zoë", "Їжак", "ann_b", "🦊", ""].map(lettersOf)).toEqual(["ZOE", "ІЖАК", "ANNB", "X", "X"]);
  });

  it("lies within the foot, faces down and reads the right way round from below", () => {
    for (const pot of POTS) for (const name of NAMES) {
      const plain = turnPot(pot);
      const { position, index } = signPot(plain, pot, name);
      const spotOf = (vertex: number): Vec => [toMetres(position[vertex * 4]!), toMetres(position[vertex * 4 + 1]!), toMetres(position[vertex * 4 + 2]!)];
      const own = Array.from(index.slice(plain.index.length));
      expect(own.length).toBeGreaterThan(0);
      for (const vertex of own) {
        const [x, y, z] = spotOf(vertex);
        expect(y).toBeLessThanOrEqual(0);
        expect(Math.hypot(x, z)).toBeLessThan(radiusAt(pot.clay, 0));
      }
      const down = Array.from({ length: own.length / 3 }, (_, i) => {
        const [a, b, c] = [own[i * 3]!, own[i * 3 + 1]!, own[i * 3 + 2]!].map(spotOf) as [Vec, Vec, Vec];
        return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      });
      expect(Math.max(...down)).toBeLessThanOrEqual(0);
    }
  });
});
