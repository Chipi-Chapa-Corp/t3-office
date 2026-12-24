import { WorkBenchSchema } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { KitBatch } from "../world/kitBatch.ts";
import { Kit } from "../world/kitMesh.ts";
import { findZones, furnishOffice, OfficePlan } from "../world/officePlan.ts";
import { openWorkshop } from "../world/workshop.ts";
import { KINDS } from "./catalog.ts";
import { nameOfPlace } from "./goods.ts";
import { Usables } from "./usables.ts";
import { usesOf } from "./uses.ts";

const plan = new OfficePlan(createMap(8, 7));
const { placements, glows } = furnishOffice(plan, findZones(plan, []), []);
const NOW = { timeSec: 100, hour: 12 };
const MOMENT = { ...NOW, clockSec: 100, focus: { x: 3, z: 4 } };

function furnish(benches: BenchStore) {
  const [heard, darkened] = [vi.fn(), vi.fn()];
  const uses = new Usables(benches, heard, vi.fn());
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

it.each([[1.3, 1], [60, 0]])("a splash told %d s ago, between two frames, is heard and seen %d times", (seconds, times) => {
  let now = 1_000;
  const hydrant = { asset: "hydrant", x: 3, y: 0, z: 4, rotY: 0, scale: 1 };
  const benches = new BenchStore(() => undefined, () => now);
  const [heard, splashed] = [vi.fn(), vi.fn()];
  const uses = new Usables(benches, heard, splashed);
  uses.attach("town", [hydrant], new KitBatch(new Kit(openWorkshop("town")), [hydrant], "street"), () => true);
  const { id, work } = WorkBenchSchema.parse(uses.near(3, 4)[0]!.press!.request);
  benches.hear({ id, work, by: "them", at: now });
  now += seconds * 1000;
  for (let frame = 0; frame < 3; frame += 1) {
    uses.refresh(NOW);
    uses.run(MOMENT);
  }
  for (const told of [heard, splashed]) expect(told).toHaveBeenCalledTimes(times);
});

it("a knock on a street lamp makes it flicker for everybody and leaves it standing as before", () => {
  let now = 1_000;
  const lamp = { asset: "lamp", x: 3, y: 0, z: 4, rotY: 0.4, scale: 0.8 };
  const kit = new Kit(openWorkshop("town"));
  const street = (benches: BenchStore) => {
    const batch = new KitBatch(kit, [lamp], "street");
    const [heard, darkened] = [vi.fn(), vi.spyOn(batch, "darken")];
    const uses = new Usables(benches, heard, vi.fn());
    uses.attach("town", [lamp], batch, () => true);
    const [mesh] = batch.root.children as [THREE.BatchedMesh];
    return { uses, heard, darkened, where: () => mesh.getMatrixAt(0, new THREE.Matrix4()).elements.map((n) => Math.round(n * 1e5)) };
  };
  const [mine, theirs] = [0, 1].map(() => new BenchStore(() => undefined, () => now)) as [BenchStore, BenchStore];
  const [me, they] = [street(mine), street(theirs)];
  const stood = me.where();
  const { id, work } = WorkBenchSchema.parse(me.uses.near(3, 4)[0]!.press!.request);
  for (const knock of [1, 2]) {
    now += 5_000;
    mine.work(id, work);
    theirs.hear({ id, work, by: "me", at: now });
    now += 50;
    for (const { uses, heard, where } of [me, they]) {
      expect(uses.refresh(NOW)).toBe(false);
      uses.run(MOMENT);
      expect(heard).toHaveBeenCalledTimes(knock);
      expect(where()).not.toEqual(stood);
    }
  }
  const late = street(theirs);
  for (let frame = 0; frame < 100; frame += 1, now += 16) for (const { uses } of [me, they, late]) {
    uses.refresh(NOW);
    uses.run(MOMENT);
  }
  expect(late.heard).not.toHaveBeenCalled();
  for (const { darkened, where } of [me, they, late]) {
    expect(new Set(darkened.mock.calls.map(([, isDark]) => isDark))).toEqual(new Set([true, false]));
    expect(darkened).toHaveBeenLastCalledWith(0, false);
    expect(where()).toEqual(stood);
  }
});
