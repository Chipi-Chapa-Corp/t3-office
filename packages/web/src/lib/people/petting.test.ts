import { type CatDoing, type Look, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import { POSES, STROKES } from "../cat/poses.ts";
import { heightAt, trianglesOf } from "../cat/testing/contact.ts";
import { cutsBetween, solidOf } from "../things/testing/clearance.ts";
import type { PackedFigure } from "./form.ts";
import { Petting } from "./petting.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";
import { Doll } from "./testing/doll.ts";
import { LOOKS } from "./testing/looks.ts";

const FRAME = 1 / 30;
const DOINGS = (Object.keys(STROKES) as CatDoing[]).filter((doing) => doing !== "held");
const SPOTS = DOINGS.filter((doing) => doing !== "stand").flatMap((doing) => ([[0, 0.6], [0.47, 1]] as const).map(([height, distance]) => [doing, height, distance] as const));
const TURNS = { behind: 0, side: 1.6, facing: 3.1 } as const;
const SOFT = 0.032;
const TOUCHING = 0.021;

let near: PackedFigure;
beforeAll(async () => {
  near = (await carveCat()).near;
}, 60_000);

function pet(look: Look, doing: CatDoing, height: number, distance: number, turn: number) {
  const skeleton = createSkeleton(encodeLook(look));
  const root = new THREE.Group();
  root.add(skeleton.root);
  const body = bearerBodyOf(gaitBodyOf(root, skeleton), skeleton);
  const cat = new THREE.Object3D();
  cat.position.set(0, height, distance);
  cat.rotation.y = turn;
  cat.updateMatrixWorld();
  const fur = { place: cat.matrixWorld, ...STROKES[doing] };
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
  return { petting, step, body, cat, skeleton };
}

describe("petting the cat", () => {
  it.each(DOINGS)("goes along her fur, not through it or above it: %s", (doing) => {
    const { back, crown } = STROKES[doing];
    for (const [x, y, z] of [...back, ...crown]) expect(Math.abs(heightAt(near, POSES[doing], x, z) - y), `${x} ${z}`).toBeLessThan(0.008);
  });

  it.each(SPOTS)("strokes her back, or her crown when she faces the hand: %s at %d m, from %d m", (doing, height, distance) => {
    for (const [side, turn] of Object.entries(TURNS)) {
      const { step } = pet(LOOKS.tee!, doing, height, distance, turn);
      for (let time = 0; time < 0.5; time += FRAME) step(true);
      const [from, , to] = STROKES[doing][side === "facing" ? "crown" : "back"].map((at) => new THREE.Vector3(...at));
      const way = to!.clone().sub(from!);
      const touched = Array.from({ length: 60 }, () => step(true)).filter((palm) => Math.abs(heightAt(near, POSES[doing], palm.x, palm.z) - palm.y) < 0.025).map((palm) => palm.sub(from!).dot(way) / way.lengthSq());
      expect(touched.length, side).toBeGreaterThan(30);
      expect(Math.min(...touched), side).toBeLessThan(0.2);
      expect(Math.max(...touched), side).toBeGreaterThan(0.8);
    }
  }, 20_000);

  it.each(SPOTS)("keeps knees, chest and head off her, and the arm out of her: %s at %d m, from %d m", (doing, height, distance) => {
    const solid = solidOf(trianglesOf(near, POSES[doing]));
    const met: string[] = [];
    for (const [name, look] of Object.entries(LOOKS)) for (const [side, turn] of Object.entries(TURNS)) {
      const { step, body, cat, skeleton } = pet(look, doing, height, distance, turn);
      for (let time = 0; time < 1.1; time += FRAME) step(true);
      for (const { limb, depth } of cutsBetween(solid, cat.matrixWorld, body, new Doll(look, skeleton))) if (depth > (limb === "hand" || limb === "forearm" ? SOFT : TOUCHING)) met.push(`${name} ${side}: ${limb} ${depth.toFixed(3)}`);
    }
    expect(met).toEqual([]);
  }, 40_000);

  it("ends by itself when the hand is taken away", () => {
    const { petting, step } = pet(LOOKS.tee!, "sit", 0, 0.8, 0);
    for (let time = 0; time < 1; time += FRAME) step(true);
    for (let time = 0; time < 0.6; time += FRAME) step(false);
    expect(petting.isActive).toBe(false);
  });
});
