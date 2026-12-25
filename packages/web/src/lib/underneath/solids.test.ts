import { expect, it } from "vitest";
import { Carver } from "../world/carver.ts";
import { packProps } from "../world/propPack.ts";
import { airy, block, stating } from "./solids.ts";

const crate = (): Carver => {
  const a = new Carver(1);
  a.box([1, 1, 1], [0, 0, 0.5], 0xffffff);
  return a;
};

it("takes a model at its word about what blocks the way, and measures only the silent ones", () => {
  const low = [block(-1, 1, -1, 1, 0.2)];
  const { solids } = packProps(stating({ mist: crate, step: crate, crate }, { ...airy("mist"), step: low }));
  expect(solids.mist).toEqual([]);
  expect(solids.step).toEqual(low);
  expect(solids.crate).not.toEqual([]);
});
