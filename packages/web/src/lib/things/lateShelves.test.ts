import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FLORA_RECIPES } from "../world/flora.ts";
import { KitBatch } from "../world/kitBatch.ts";
import { joinKits, packModel } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";
import { openOnApproach } from "../world/workshop.ts";
import { specOf } from "./catalog.ts";
import { nameOfPlace, Shelves } from "./goods.ts";
import { HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const VISITOR = new THREE.Vector3(HERE.x, 0, HERE.z);
const FAR_AWAY = new THREE.Vector3(HERE.x + 500, 0, HERE.z);

beforeEach(stopTheClock);
afterEach(startTheClock);

function openLate(asset: string) {
  const { store, stage, hands, world, sent } = standWith([]);
  const kit = new Kit(joinKits([packModel("oak_a", FLORA_RECIPES.oak_a!())]), async (names) => openOnApproach(names));
  const shelf: Placement = { asset, x: HERE.x, y: 0, z: HERE.z + 1, rotY: 0, scale: 1 };
  const batch = new KitBatch(kit, [shelf], "shop");
  const leaveOut = vi.spyOn(batch, "leaveOut");
  const shelves = new Shelves(kit, () => null);
  shelves.add([shelf], batch);
  stage.stock("town", shelves);
  const look = async (eye: THREE.Vector3) => {
    for (let turn = 0; turn < 4; turn += 1) {
      kit.serve(eye);
      stage.refresh(kit);
      hands.live(world);
      await new Promise(setImmediate);
    }
  };
  return { store, stage, kit, sent, leaveOut, look, first: `goods:${nameOfPlace(shelf)}-1`, offered: () => stage.goods.near(shelf.x, shelf.z, 3).map(({ id }) => id) };
}

describe("a shelf that is carved when somebody comes near", () => {
  it("offers its goods from then on, and hides those already taken", async () => {
    const { store, kit, leaveOut, look, first, offered } = openLate("window_plants");
    store.update({ id: first, step: 0, place: { type: "gone", since: 0, departure: null } });
    await look(FAR_AWAY);
    expect(offered()).toEqual([]);
    await look(VISITOR);
    const goods = kit.goodsOf("window_plants");
    expect(goods.length).toBeGreaterThan(1);
    expect(offered()).toHaveLength(goods.length - 1);
    expect(offered()).not.toContain(first);
    expect(leaveOut).toHaveBeenLastCalledWith(0, [goods[0]]);
  });

  it("is carved at once for whoever sees one of its goods in somebody's hands", async () => {
    const { store, stage, sent, look, first } = openLate("window_books");
    store.update({ id: first, step: 0, place: { type: "held", by: "me", isUsed: false } });
    stage.refresh(null);
    expect(specOf(first)).toBeNull();
    await look(FAR_AWAY);
    expect(sent).toEqual([]);
    expect(stage.carried.map(({ id }) => id)).toEqual([first]);
  });
});
