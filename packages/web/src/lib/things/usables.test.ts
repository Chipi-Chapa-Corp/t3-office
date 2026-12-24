import { WorkBenchSchema } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { KitBatch } from "../world/kitBatch.ts";
import { Kit } from "../world/kitMesh.ts";
import { findZones, furnishOffice, OfficePlan } from "../world/officePlan.ts";
import { openWorkshop } from "../world/testing/kitModels.ts";
import { KINDS } from "./catalog.ts";
import { Usables } from "./usables.ts";
import { useOf } from "./uses.ts";

const plan = new OfficePlan(createMap(8, 7));
const EVERYWHERE = [0, 0, Infinity] as const;
const { placements, glows } = furnishOffice(plan, findZones(plan, []), []);

function furnish(benches: BenchStore) {
  const [heard, darkened] = [vi.fn(), vi.fn()];
  const uses = new Usables(benches, heard);
  uses.attach("office", placements, { darken: darkened } as unknown as KitBatch);
  return { uses, heard, darkened };
}

it("a lamp goes out for everybody when somebody switches it, with its light on the floor, and comes on again", () => {
  const [mine, theirs] = [0, 1].map(() => new BenchStore(() => undefined, () => 0)) as [BenchStore, BenchStore];
  const [me, they] = [furnish(mine), furnish(theirs)];
  const { from: lamp } = glows.find(({ from }) => from)!;
  const press = () => me.uses.near(...EVERYWHERE).find(({ spot: { at } }) => at[0] === lamp!.x && at[2] === lamp!.z)!.press!;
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
  const { id } = furnish(benches).uses.near(...EVERYWHERE).find(({ spot: { at } }) => at[0] === lamp!.x && at[2] === lamp!.z)!;
  benches.work(id, "1");
  const { uses, heard } = furnish(benches);
  expect(uses.isDark(lamp!)).toBe(true);
  expect(uses.refresh()).toBe(false);
  expect(heard).not.toHaveBeenCalled();
});

it.each([["water_cooler", "water"], ["printer", "page"]])("a %s gives everybody a %s of their own", (asset, kind) => {
  const { x, z } = placements.find((placement) => placement.asset === asset)!;
  const { uses } = furnish(new BenchStore(() => undefined, () => 0));
  expect(uses.near(...EVERYWHERE).find(({ spot: { at } }) => at[0] === x && at[2] === z)!.press!.request).toEqual({ type: "lend", kind });
  expect(KINDS).toHaveProperty(kind);
});

it("every object with a use has a name of its own", () => {
  const { uses } = furnish(new BenchStore(() => undefined, () => 0));
  const names = uses.near(...EVERYWHERE).map(({ id }) => id);
  expect(names).toHaveLength(placements.filter(({ asset }) => useOf(asset)).length);
  expect(new Set(names).size).toBe(names.length);
});

it("a knock on a street lamp makes it flicker for everybody and leaves it standing as before", () => {
  let now = 1_000;
  const lamp = { asset: "lamp", x: 3, y: 0, z: 4, rotY: 0.4, scale: 0.8 };
  const kit = new Kit(openWorkshop("town"));
  const street = (benches: BenchStore) => {
    const batch = new KitBatch(kit, [lamp], "street");
    const [heard, darkened] = [vi.fn(), vi.spyOn(batch, "darken")];
    const uses = new Usables(benches, heard);
    uses.attach("town", [lamp], batch);
    const [mesh] = batch.root.children as [THREE.BatchedMesh];
    return { uses, heard, darkened, where: () => mesh.getMatrixAt(0, new THREE.Matrix4()).elements.map((n) => Math.round(n * 1e5)) };
  };
  const [mine, theirs] = [0, 1].map(() => new BenchStore(() => undefined, () => now)) as [BenchStore, BenchStore];
  const [me, they] = [street(mine), street(theirs)];
  const stood = me.where();
  const { id, work } = WorkBenchSchema.parse(me.uses.near(3, 4, 1)[0]!.press!.request);
  for (const knock of [1, 2]) {
    now += 5_000;
    mine.work(id, work);
    theirs.hear({ id, work, by: "me", at: now });
    now += 50;
    for (const { uses, heard, where } of [me, they]) {
      expect(uses.refresh()).toBe(false);
      expect(heard).toHaveBeenCalledTimes(knock);
      expect(where()).not.toEqual(stood);
    }
  }
  const late = street(theirs);
  for (let frame = 0; frame < 100; frame += 1, now += 16) for (const { uses } of [me, they, late]) uses.refresh();
  expect(late.heard).not.toHaveBeenCalled();
  for (const { darkened, where } of [me, they, late]) {
    expect(new Set(darkened.mock.calls.map(([, isDark]) => isDark))).toEqual(new Set([true, false]));
    expect(darkened).toHaveBeenLastCalledWith(0, false);
    expect(where()).toEqual(stood);
  }
});
