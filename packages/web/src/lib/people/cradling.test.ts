import { encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import { POSES } from "../cat/poses.ts";
import { trianglesOf } from "../cat/testing/contact.ts";
import { depthAt } from "../physics/testing/solid.ts";
import { type Solid, cutsBetween, gapBetween, solidOf } from "../things/testing/clearance.ts";
import { Cradling } from "./cradling.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";
import { Doll } from "./testing/doll.ts";
import { LOOKS } from "./testing/looks.ts";

const FRAME = 1 / 30;
const SOFT = 0.024;
const FARTHEST = 0.015;
const ELBOW = 0.01;

let solid: Solid;
beforeAll(async () => {
  solid = solidOf(trianglesOf((await carveCat()).near, POSES.held));
}, 60_000);

function carry(look: (typeof LOOKS)[keyof typeof LOOKS], seconds: number) {
  const skeleton = createSkeleton(encodeLook(look));
  const root = new THREE.Group();
  root.add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const bed = new THREE.Matrix4().makeRotationY(1).setPosition(0.1, 0.47, 0.8);
  const cradling = new Cradling();
  for (let time = 0; time < seconds; time += FRAME) {
    skeleton.body.position.set(0, 0, 0);
    skeleton.body.rotation.set(0, 0, 0);
    for (const joint of [...body.arms.flatMap(({ shoulder, elbow, wrist }) => [shoulder, elbow, wrist]), ...body.legs.flatMap(({ hip, knee, ankle }) => [hip, knee, ankle])]) joint.rotation.set(0, 0, 0);
    cradling.step(true, FRAME);
    root.updateMatrixWorld(true);
    cradling.pose(body, bed);
    root.updateMatrixWorld(true);
  }
  return { cradling, body, doll: new Doll(look, skeleton), bed };
}

describe("carrying the cat", () => {
  it.each(Object.entries(LOOKS))("lies in the arms, not in the body, with both hands on her: %s", (_, look) => {
    const { cradling, body, doll } = carry(look, 1.5);
    expect(cradling.lifted).toBe(1);
    expect(cutsBetween(solid, cradling.place, body, doll).filter(({ limb, depth }) => depth > (limb === "hand" || limb === "forearm" ? SOFT : 0.006))).toEqual([]);
    for (const hand of [0, 1] as const) expect(gapBetween(solid, cradling.place, body, hand)).toBeLessThan(FARTHEST);
  });

  it.each(Object.entries(LOOKS))("goes round the body with the elbows, not through it: %s", (_, look) => {
    const { body, doll } = carry(look, 1.5);
    const { grid, isFull } = solidOf(doll.trianglesIn(new THREE.Matrix4()).torso);
    for (const { elbow } of body.arms) {
      const [x, y, z] = elbow.getWorldPosition(new THREE.Vector3()).toArray().map((value, axis) => Math.floor((value - grid.low[axis]!) / grid.cell)) as [number, number, number];
      expect(depthAt(grid, isFull, [x, y, z])).toBeLessThan(ELBOW);
    }
  });

  it("is taken from where she lies", () => {
    const { cradling, bed } = carry(Object.values(LOOKS)[0]!, 0.4);
    expect(new THREE.Vector3().setFromMatrixPosition(cradling.place).distanceTo(new THREE.Vector3().setFromMatrixPosition(bed))).toBeLessThan(0.01);
  });
});
