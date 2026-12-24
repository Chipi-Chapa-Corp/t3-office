import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { carveRecipes, joinKits, packModel } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { PARK_PROPS } from "../world/parkProps.ts";
import { SHOP_PROPS } from "../world/shopProps.ts";
import { specOf } from "./catalog.ts";
import { knowGoodsOf } from "./goods.ts";
import { cutsBetween, gapBetween, solidOfModel } from "./testing/clearance.ts";
it("grip", () => {
  vi.useFakeTimers({ toFake: ["performance"] });
  const packed = joinKits(carveRecipes({ vegetable_bed: PARK_PROPS.vegetable_bed, pizza_counter: SHOP_PROPS.pizza_counter }).map(([n, g]) => packModel(n, g)));
  knowGoodsOf(new Kit(packed));
  const say = (o: unknown) => process.stdout.write(`GRIP ${JSON.stringify(o, (_k, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v))}\n`);
  for (const shelf of ["vegetable_bed", "pizza_counter"]) {
    const model = packed.models.find(({ name }) => name === `${shelf}#1`)!;
    say({ shelf, good: model.good });
    const id = `goods:${shelf}-0-0-0-1`;
    const spec = specOf(id)!;
    say(spec.carry);
    const solid = solidOfModel({ position: packed.position, index: packed.index.subarray(model.start, model.start + model.count) });
    const actor = new Actor(LOOKS.tee!);
    const doll = new Doll(LOOKS.tee!, actor.skeleton);
    actor.hold(id, false, 0);
    for (const time of actor.play({ pace: 0 }, 1.63)) {
      if (time < 1.6) continue;
      const { matrix, motion } = actor.bearers.carriageOf("me", id)!;
      const place = matrix.clone().multiply(spec.pieces(motion)[0]!.matrix!);
      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(matrix.clone().invert()).toArray();
      actor.body.arms.forEach((arm, i) => say({ i, shoulder: at(arm.shoulder), elbow: at(arm.elbow), hand: at(arm.hand), gap: gapBetween(solid, place, actor.body, i as 0 | 1) }));
      say({ thingAt: new THREE.Vector3().setFromMatrixPosition(matrix).toArray(), cuts: cutsBetween(solid, place, actor.body, doll) });
      break;
    }
  }
  expect(1).toBe(1);
});
