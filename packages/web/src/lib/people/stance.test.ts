import * as THREE from "three";
import { expect, it } from "vitest";
import { type Stance, defaultLook, encodeLook } from "@t3-office/protocol";
import { createGait } from "../gait3d.ts";
import { SIDES } from "./anatomy.ts";
import { ROUTINES, STEPPER } from "./dancing.ts";
import { type Joint, bearerBodyOf, createSkeleton, gaitBodyOf } from "./skeleton.ts";
import { Standing } from "./stance.ts";

const FRAME = 1 / 60;

function person(routine = STEPPER) {
  const skeleton = createSkeleton(encodeLook(defaultLook("ann")));
  const root = new THREE.Group();
  root.add(skeleton.root);
  const parts = gaitBodyOf(root, skeleton);
  const [gait, body, standing] = [createGait(parts), bearerBodyOf(parts, skeleton), new Standing({ routine, behind: 0 })];
  let seconds = 0;
  const live = (stance: Stance | null, forSeconds: number, watch: () => void = () => undefined) => {
    for (const until = seconds + forSeconds; seconds < until; seconds += FRAME) {
      for (const joint of [skeleton.leftArm, skeleton.rightArm, skeleton.leftElbow, skeleton.rightElbow]) joint.rotation.set(0, 0, 0);
      skeleton.body.rotation.set(0, 0, 0);
      [skeleton.body.position.x, skeleton.body.position.z] = [0, 0];
      gait.step(FRAME, true, standing.posture);
      standing.step(stance, false, seconds * 2, FRAME);
      standing.pose(body, SIDES, null);
      root.updateMatrixWorld(true);
      watch();
    }
  };
  const at = (joint: Joint) => skeleton[joint].getWorldPosition(new THREE.Vector3());
  return { standing, live, at };
}

it("somebody who sits down ends up on the floor cross-legged, hands on the knees, and gets up again", () => {
  const { standing, live, at } = person();
  live(null, 0.5);
  const standingHead = at("head").y;
  const planted = [at("leftAnkle"), at("rightAnkle")];
  const highest = [0, 0];
  let bothLifted = 0;
  live("floor", 1.5, () => {
    const lifts = (["leftAnkle", "rightAnkle"] as const).map((ankle, i) => at(ankle).y - planted[i]!.y);
    lifts.forEach((lift, i) => (highest[i] = Math.max(highest[i]!, lift)));
    if (lifts.every((lift) => lift > 0.02)) bothLifted += FRAME;
  });
  for (const lift of highest) expect(lift).toBeGreaterThan(0.03);
  expect(bothLifted).toBeLessThan(0.15);
  expect(at("leftLeg").y).toBeGreaterThan(0.08);
  expect(at("leftLeg").y).toBeLessThan(0.25);
  for (const [knee, ankle, hand, side] of [["leftKnee", "leftAnkle", "leftHand", -1], ["rightKnee", "rightAnkle", "rightHand", 1]] as const) {
    expect(at(knee).x * side).toBeGreaterThan(0.2);
    expect(at(ankle).x * side).toBeLessThan(0);
    for (const joint of [knee, ankle]) expect(at(joint).y).toBeGreaterThan(0.03);
    expect(at(hand).distanceTo(at(knee))).toBeLessThan(0.16);
  }
  live(null, 1);
  expect(standing.isActive).toBe(false);
  expect(at("head").y).toBeCloseTo(standingHead, 1);
});

it.each(ROUTINES.map((routine) => [routine]))("a dancer moves hips and hands with the beat, never jumps, and puts every foot down where it was", (routine) => {
  const { live, at } = person(routine);
  live(null, 0.5);
  const feet = [at("leftAnkle"), at("rightAnkle")];
  live("dance", 0.5);
  const [hips, hands]: [THREE.Vector3[], number[]] = [[], []];
  const lowest = [1, 1];
  live("dance", 16, () => {
    hips.push(at("body"));
    hands.push(at("leftHand").y);
    const lifts = (["leftAnkle", "rightAnkle"] as const).map((ankle, i) => {
      const { x, y, z } = at(ankle).sub(feet[i]!);
      expect(Math.hypot(x, z)).toBeLessThan(0.03);
      return y;
    });
    lifts.forEach((lift, i) => (lowest[i] = Math.min(lowest[i]!, Math.abs(lift))));
    expect(Math.min(...lifts)).toBeLessThan(0.01);
  });
  for (const lift of lowest) expect(lift).toBeLessThan(0.005);
  expect(Math.max(...hands) - Math.min(...hands)).toBeGreaterThan(0.25);
  expect(new THREE.Box3().setFromPoints(hips).getSize(new THREE.Vector3()).length()).toBeGreaterThan(0.03);
});
