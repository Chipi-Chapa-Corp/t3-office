import { WorkBenchSchema } from "@t3-office/protocol";
import { expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import { findZones, furnishOffice, OfficePlan } from "../world/officePlan.ts";
import { KINDS } from "./catalog.ts";
import { Usables } from "./usables.ts";
import { useOf } from "./uses.ts";

const plan = new OfficePlan(createMap(8, 7));
const { placements, glows } = furnishOffice(plan, findZones(plan, []), []);

function furnish(benches: BenchStore) {
  const [heard, darkened] = [vi.fn(), vi.fn()];
  const uses = new Usables(benches, heard);
  uses.attach(placements, { darken: darkened } as unknown as KitBatch);
  return { uses, heard, darkened };
}

it("a lamp goes out for everybody when somebody switches it, with its light on the floor, and comes on again", () => {
  const [mine, theirs] = [0, 1].map(() => new BenchStore(() => undefined, () => 0)) as [BenchStore, BenchStore];
  const [me, they] = [furnish(mine), furnish(theirs)];
  const { from: lamp } = glows.find(({ from }) => from)!;
  const press = () => me.uses.offered.find(({ spot: { at } }) => at[0] === lamp!.x && at[2] === lamp!.z)!.press!;
  for (const [action, isDark] of [["Switch off", true], ["Switch on", false]] as const) {
    const { request, action: offered } = press();
    expect(offered).toBe(action);
    const { id, work } = WorkBenchSchema.parse(request);
    mine.work(id, work);
    theirs.hear({ id, work, by: "me", at: 0 });
    for (const { uses, heard, darkened } of [me, they]) {
      expect(uses.refresh()).toBe(true);
      expect(uses.refresh()).toBe(false);
      expect(uses.isDark(lamp!)).toBe(isDark);
      expect(darkened).toHaveBeenLastCalledWith(placements.indexOf(lamp!), isDark);
      expect(heard).toHaveBeenCalledTimes(isDark ? 1 : 2);
    }
  }
});

it("somebody who comes later finds the lamp as it was left, without hearing the switch", () => {
  const benches = new BenchStore(() => undefined, () => 0);
  const { from: lamp } = glows.find(({ from }) => from)!;
  const { id } = furnish(benches).uses.offered.find(({ spot: { at } }) => at[0] === lamp!.x && at[2] === lamp!.z)!;
  benches.work(id, "1");
  const { uses, heard } = furnish(benches);
  expect(uses.isDark(lamp!)).toBe(true);
  expect(uses.refresh()).toBe(false);
  expect(heard).not.toHaveBeenCalled();
});

it.each([["water_cooler", "water"], ["printer", "page"]])("a %s gives everybody a %s of their own", (asset, kind) => {
  const { x, z } = placements.find((placement) => placement.asset === asset)!;
  const { uses } = furnish(new BenchStore(() => undefined, () => 0));
  expect(uses.offered.find(({ spot: { at } }) => at[0] === x && at[2] === z)!.press!.request).toEqual({ type: "lend", kind });
  expect(KINDS).toHaveProperty(kind);
});

it("every object with a use has a name of its own", () => {
  const { uses } = furnish(new BenchStore(() => undefined, () => 0));
  const names = uses.offered.map(({ id }) => id);
  expect(names).toHaveLength(placements.filter(({ asset }) => useOf(asset)).length);
  expect(new Set(names).size).toBe(names.length);
});
