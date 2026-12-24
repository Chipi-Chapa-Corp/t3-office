import { WorkBenchSchema } from "@t3-office/protocol";
import { expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import type { KitBatch } from "../world/kitBatch.ts";
import { findZones, furnishOffice, OfficePlan } from "../world/officePlan.ts";
import { nameOfPlace } from "../world/plan.ts";
import { KINDS } from "./catalog.ts";
import { Usables } from "./usables.ts";
import { usesOf } from "./uses.ts";

const plan = new OfficePlan(createMap(8, 7));
const { placements, glows } = furnishOffice(plan, findZones(plan, []), []);
const NOW = { timeSec: 100, hour: 12 };

function furnish(benches: BenchStore) {
  const [heard, darkened] = [vi.fn(), vi.fn()];
  const uses = new Usables(benches, heard);
  uses.attach("office", placements, { darken: darkened } as unknown as KitBatch, () => true);
  const pressAt = (placement: { readonly asset: string; readonly x: number; readonly y: number; readonly z: number }) =>
    uses.near(placement.x, placement.z).find(({ id }) => id === nameOfPlace(placement as (typeof placements)[number]))!.press!;
  return { uses, heard, darkened, pressAt };
}

it("a lamp goes out for everybody when somebody switches it, with its light on the floor, and comes on again", () => {
  const [mine, theirs] = [0, 1].map(() => new BenchStore(() => undefined, () => 0)) as [BenchStore, BenchStore];
  const [me, they] = [furnish(mine), furnish(theirs)];
  const { from: lamp } = glows.find(({ from }) => from)!;
  for (const [action, isDark] of [["Switch off", true], ["Switch on", false]] as const) {
    const { request, action: offered } = me.pressAt(lamp!);
    expect(offered).toBe(action);
    const { id, work } = WorkBenchSchema.parse(request);
    mine.work(id, work);
    theirs.hear({ id, work, by: "me", at: 0 });
    for (const { uses, heard, darkened } of [me, they]) {
      expect(uses.refresh(NOW)).toBe(true);
      expect(uses.refresh(NOW)).toBe(false);
      expect(uses.isDark(lamp!)).toBe(isDark);
      expect(darkened).toHaveBeenLastCalledWith(placements.indexOf(lamp!), isDark);
      expect(heard).toHaveBeenCalledTimes(isDark ? 1 : 2);
    }
  }
});

it("somebody who comes later finds the lamp as it was left, without hearing the switch", () => {
  const benches = new BenchStore(() => undefined, () => 0);
  const { from: lamp } = glows.find(({ from }) => from)!;
  benches.work(nameOfPlace(lamp!), "1");
  const { uses, heard } = furnish(benches);
  expect(uses.isDark(lamp!)).toBe(true);
  expect(uses.refresh(NOW)).toBe(false);
  expect(heard).not.toHaveBeenCalled();
});

it.each([["water_cooler", "water"], ["printer", "page"]])("a %s gives everybody a %s of their own", (asset, kind) => {
  const { pressAt } = furnish(new BenchStore(() => undefined, () => 0));
  expect(pressAt(placements.find((placement) => placement.asset === asset)!).request).toEqual({ type: "lend", kind, told: null });
  expect(KINDS).toHaveProperty(kind);
});

it("every object with a use has a name of its own", () => {
  const { uses } = furnish(new BenchStore(() => undefined, () => 0));
  const names = new Set(placements.flatMap(({ x, z }) => uses.near(x, z)).map(({ id }) => id));
  expect(names.size).toBe(placements.filter(({ asset }) => usesOf(asset).length > 0).length);
});
