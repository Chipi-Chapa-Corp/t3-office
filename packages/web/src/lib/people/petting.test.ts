import { type CatDoing, defaultLook, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import { BACKS, POSES } from "../cat/poses.ts";
import { heightAt } from "../cat/testing/contact.ts";
import type { PackedFigure } from "./form.ts";
import { type Fur, Petting } from "./petting.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";

const FRAME = 1 / 30;
const DOINGS = Object.keys(BACKS) as CatDoing[];

let near: PackedFigure;
beforeAll(async () => {
  near = (await carveCat()).near;
}, 60_000);

function pet(doing: CatDoing, height: number, distance: number, turn: number) {
  const skeleton = createSkeleton(encodeLook(defaultLook("ann")));
  const root = new THREE.Group();
  root.add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const cat = new THREE.Object3D();
  cat.position.set(0, height, distance);
  cat.rotation.y = turn;
  cat.updateMatrixWorld();
  const fur: Fur = { place: cat.matrixWorld, back: BACKS[doing] };
  const petting = new Petting();
  const step = (isPetting: boolean) => {
    skeleton.body.position.set(0, 0, 0);
    skeleton.body.rotation.set(0, 0, 0);
    for (const joint of [...body.arms.flatMap(({ shoulder, elbow, wrist }) => [shoulder, elbow, wrist]), ...body.legs.flatMap(({ hip, knee, ankle }) => [hip, knee, ankle])]) joint.rotation.set(0, 0, 0);
    root.position.set(0, 0, 0);
    petting.step(isPetting, FRAME);
    if (petting.isActive) petting.stepUp(root.position, fur);
    root.updateMatrixWorld(true);
    petting.pose(body, [-1, 1], fur);
    root.updateMatrixWorld(true);
    return cat.worldToLocal(body.arms[0].hand.getWorldPosition(new THREE.Vector3()));
  };
  return { petting, step };
}

describe("petting the cat", () => {
  it.each(DOINGS)("goes along her back, not through it or above it: %s", (doing) => {
    for (const [x, y, z] of BACKS[doing]) expect(Math.abs(heightAt(near, POSES[doing], x, z) - y), `${x} ${z}`).toBeLessThan(0.008);
  });

  it.each(DOINGS.flatMap((doing) => ([[0, 0.6], [0.47, 1]] as const).map(([height, distance]) => [doing, height, distance] as const)))("lays the hand on her fur and strokes from her neck to her tail: %s at %d m, from %d m", (doing, height, distance) => {
    for (const turn of [0, 1.6, 3.9]) {
      const { step } = pet(doing, height, distance, turn);
      for (let time = 0; time < 0.5; time += FRAME) step(true);
      const [neck, , tail] = BACKS[doing].map((at) => new THREE.Vector3(...at));
      const way = tail!.clone().sub(neck!);
      const touched = Array.from({ length: 60 }, () => step(true)).filter((palm) => Math.abs(heightAt(near, POSES[doing], palm.x, palm.z) - palm.y) < 0.025).map((palm) => palm.sub(neck!).dot(way) / way.lengthSq());
      expect(touched.length, `turned ${turn}`).toBeGreaterThan(30);
      expect(Math.min(...touched)).toBeLessThan(0.2);
      expect(Math.max(...touched)).toBeGreaterThan(0.8);
    }
  }, 20_000);

  it("ends by itself when the hand is taken away", () => {
    const { petting, step } = pet("sit", 0, 0.8, 0);
    for (let time = 0; time < 1; time += FRAME) step(true);
    for (let time = 0; time < 0.6; time += FRAME) step(false);
    expect(petting.isActive).toBe(false);
  });
});
