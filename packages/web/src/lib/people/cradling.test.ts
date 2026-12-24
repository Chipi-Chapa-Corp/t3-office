import { type CatMood, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { carveCat } from "../../../bake/bakeCat.ts";
import { CAT } from "../cat/beast.ts";
import { poseInArms } from "../cat/inArms.ts";
import { POSES } from "../cat/poses.ts";
import { type Pose, Rig } from "../cat/rig.ts";
import { trianglesOf } from "../cat/testing/contact.ts";
import { depthAt } from "../physics/testing/solid.ts";
import { type Solid, cutsBetween, gapBetween, solidOf } from "../things/testing/clearance.ts";
import { Cradling } from "./cradling.ts";
import type { PackedFigure } from "./form.ts";
import { bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";
import { Doll } from "./testing/doll.ts";
import { LOOKS } from "./testing/looks.ts";

const FRAME = 1 / 30;
const PRESSED = { least: 0.004, most: 0.056 } as const;
const FARTHEST = 0.015;
const ELBOW = 0.01;
const TOES = 0.03;
const OPENS = 0.8;
const NESTLES = 0.015;

let cat: PackedFigure;
beforeAll(async () => {
  cat = (await carveCat()).near;
}, 60_000);
const solids = new Map<Pose, Solid>();
function solidIn(pose: Pose): Solid {
  const solid = solids.get(pose) ?? solidOf(trianglesOf(cat, pose));
  solids.set(pose, solid);
  return solid;
}

function carry(look: (typeof LOOKS)[keyof typeof LOOKS], seconds: number, mood: CatMood = "content") {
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
    cradling.step(mood, FRAME);
    root.updateMatrixWorld(true);
    cradling.pose(body, bed);
    root.updateMatrixWorld(true);
  }
  return { cradling, body, doll: new Doll(look, skeleton), bed };
}

describe("carrying the cat", () => {
  it.each(Object.entries(LOOKS).flatMap(([name, look]) => (["held", "slumped"] as const).map((pose) => ({ name, look, pose }))))("lies $pose with her side against the chest and both hands on her: $name", ({ look, pose }) => {
    const { cradling, body, doll } = carry(look, 4.5, pose === "held" ? "content" : "asleep");
    const solid = solidIn(POSES[pose]);
    expect([cradling.lifted, cradling.asleep]).toEqual([1, pose === "held" ? 0 : 1]);
    const pressed = cutsBetween(solid, cradling.place, body, doll).find(({ limb }) => limb === "torso")!.depth;
    expect(pressed).toBeGreaterThan(PRESSED.least);
    expect(pressed).toBeLessThan(PRESSED.most);
    for (const hand of [0, 1] as const) expect(gapBetween(solid, cradling.place, body, hand)).toBeLessThan(FARTHEST);
  });

  it.each(Object.entries(LOOKS))("hangs both front paws and a hind leg over the arm that carries her: %s", (_, look) => {
    const { cradling, body } = carry(look, 1.5);
    const [elbow, wrist] = [body.arms[1].elbow, body.arms[1].wrist].map((joint) => joint.getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3];
    const rig = new Rig(CAT);
    rig.bend(POSES.held);
    for (const bone of ["leftPaw", "rightPaw", "rightToes"] as const) {
      const toes = new THREE.Vector3(0, 0, TOES).applyMatrix4(rig.bones[bone]).applyMatrix4(cradling.place);
      const arm = new THREE.Line3(elbow, wrist).closestPointToPoint(toes, true, new THREE.Vector3());
      expect(toes.z).toBeGreaterThan(arm.z);
      expect(toes.y).toBeLessThan(arm.y);
    }
  });

  it.each(Object.entries(LOOKS))("goes round her with both forearms, not through her, and bends no wrist so far that it opens: %s", (_, look) => {
    const { cradling, body } = carry(look, 1.5);
    const { grid, isFull } = solidIn(POSES.held);
    const intoHer = cradling.place.clone().invert();
    for (const { elbow, wrist } of body.arms) {
      const [from, to] = [elbow, wrist].map((joint) => joint.getWorldPosition(new THREE.Vector3()).applyMatrix4(intoHer)) as [THREE.Vector3, THREE.Vector3];
      for (let share = 0; share <= 1; share += 0.1) {
        const at = from.clone().lerp(to, share).toArray().map((value, axis) => Math.floor((value - grid.low[axis]!) / grid.cell)) as [number, number, number];
        const isAround = at.every((cell, axis) => cell >= 0 && cell < grid.size[axis]!);
        expect(isAround ? depthAt(grid, isFull, at) : 0).toBeLessThan(NESTLES);
      }
      expect(wrist.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(OPENS);
    }
  });

  it("sinks two centimetres when she falls asleep", () => {
    const [awake, asleep] = (["content", "asleep"] as const).map((mood) => new THREE.Vector3().setFromMatrixPosition(carry(LOOKS.tee!, 4.5, mood).cradling.place));
    expect(awake!.y - asleep!.y).toBeCloseTo(0.02, 3);
  });

  it("kicks only while she wants down, and is quite still asleep", () => {
    const travelled = (asleep: number, restless: number) => {
      const poses = Array.from({ length: 60 }, (_, i) => poseInArms(POSES.loaf, { lifted: 1, asleep, restless }, i * FRAME));
      return (["rightHind", "tail5"] as const).map((part) => Math.max(...poses.map((pose) => pose[part][1]!)) - Math.min(...poses.map((pose) => pose[part][1]!)));
    };
    const [[kick, tip], [asleepKick, asleepTip], [wildKick]] = [travelled(0, 0), travelled(1, 0), travelled(0, 1)] as [[number, number], [number, number], [number, number]];
    expect([kick, asleepKick, asleepTip]).toEqual([0, 0, 0]);
    expect(tip).toBeGreaterThan(0.3);
    expect(wildKick).toBeGreaterThan(0.05);
  });

  it.each(Object.entries(LOOKS))("goes round the body with the elbows, not through it: %s", (_, look) => {
    const { body, doll } = carry(look, 1.5);
    const { grid, isFull } = solidOf(doll.trianglesIn(new THREE.Matrix4()).torso);
    for (const { elbow } of body.arms) {
      const [x, y, z] = elbow.getWorldPosition(new THREE.Vector3()).toArray().map((value, axis) => Math.floor((value - grid.low[axis]!) / grid.cell)) as [number, number, number];
      const isAround = [x, y, z].every((at, axis) => at >= 0 && at < grid.size[axis]!);
      expect(isAround ? depthAt(grid, isFull, [x, y, z]) : 0).toBeLessThan(ELBOW);
    }
  });

  it("is taken from where she lies", () => {
    const { cradling, bed } = carry(Object.values(LOOKS)[0]!, 0.4);
    expect(new THREE.Vector3().setFromMatrixPosition(cradling.place).distanceTo(new THREE.Vector3().setFromMatrixPosition(bed))).toBeLessThan(0.01);
  });
});
