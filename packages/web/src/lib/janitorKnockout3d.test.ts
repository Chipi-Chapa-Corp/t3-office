import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { JANITOR_FALL_MS, JANITOR_RECOVER_MS, type JanitorState } from "@t3-office/protocol";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";
import {
  aimAtJanitor,
  fallingPose,
  isBodyWithinReach,
  lyingPose,
  recoveringPose,
  type BodyPose,
} from "./janitorKnockout3d.ts";

const SETTLED_AT = 1_000;

function janitor(facing: number, fallAngle: number): JanitorState {
  return {
    x: 300,
    y: 400,
    angle: facing,
    phase: "unconscious",
    holdingMop: false,
    scrubTargetX: null,
    scrubTargetY: null,
    sleepRemainingMs: 0,
    targetRoomTitle: null,
    knockout: { angle: fallAngle, impactAt: 0, settledAt: SETTLED_AT, wakeAt: 60_000 },
    droppedMop: null,
  };
}

const directions = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

function facingYaw(pose: BodyPose): number {
  return pose.headAngle + Math.PI + pose.roll;
}

function expectSamePose(a: BodyPose, b: BodyPose): void {
  expect(a.hip.distanceTo(b.hip)).toBeLessThan(0.02);
  expect(a.tilt).toBeCloseTo(b.tilt, 1);
  expect(Math.cos(a.roll - b.roll)).toBeCloseTo(1, 2);
}

describe("janitor knockout poses", () => {
  it("starts from the direction he was facing and joins the lying pose without a jump", () => {
    for (const facing of directions) {
      for (const fallAngle of directions) {
        const state = janitor(facing, fallAngle);
        const start = fallingPose(state, fallAngle, 0);
        expect(start.tilt).toBe(0);
        expect(Math.cos(facingYaw(start) - facing)).toBeCloseTo(1, 5);
        expectSamePose(
          fallingPose(state, fallAngle, JANITOR_FALL_MS / 1000),
          lyingPose(state, fallAngle),
        );
        expectSamePose(recoveringPose(state, fallAngle, 0), lyingPose(state, fallAngle));
      }
    }
  });

  it("ends the recovery standing exactly where the server put him", () => {
    const state = janitor(0, Math.PI / 3);
    const standing = fallingPose(state, Math.PI / 3, 0);
    const end = recoveringPose(state, Math.PI / 3, JANITOR_RECOVER_MS / 1000);
    expect(end.hip.distanceTo(standing.hip)).toBeLessThan(0.001);
    expect(end.tilt).toBeCloseTo(0, 5);
  });

  it("never sinks the body into the floor", () => {
    const state = janitor(1, 2);
    for (let sec = 0; sec <= JANITOR_RECOVER_MS / 1000; sec += 0.02) {
      expect(fallingPose(state, 2, sec).hip.y).toBeGreaterThan(0.15);
      expect(recoveringPose(state, 2, sec).hip.y).toBeGreaterThan(0.15);
    }
  });

  it("aims a throw at his feet when the pointer is on his body, not at the floor behind him", () => {
    const awake: JanitorState = { ...janitor(0, 0), phase: "patrolling", knockout: null };
    const feet = new THREE.Vector3(toWorldX(awake.x), 0, toWorldZ(awake.y));
    const camera = feet.clone().add(new THREE.Vector3(8, 10, 8));
    const rayThrough = (point: THREE.Vector3): THREE.Ray =>
      new THREE.Ray(camera, point.clone().sub(camera).normalize());
    const chest = feet.clone().setY(1.3);
    expect(aimAtJanitor(rayThrough(chest), awake)).toEqual(feet);
    expect(aimAtJanitor(rayThrough(chest.clone().setX(chest.x + 2)), awake)).toBeNull();
    expect(aimAtJanitor(rayThrough(chest), janitor(0, 0))).toBeNull();
  });

  it("offers a pickup only near the body and only once it has settled", () => {
    const state = janitor(0, Math.PI / 2);
    const besideBody = { x: 330, y: 420 };
    expect(isBodyWithinReach(state, SETTLED_AT - 1, besideBody)).toBe(false);
    expect(isBodyWithinReach(state, SETTLED_AT, besideBody)).toBe(true);
    expect(isBodyWithinReach(state, SETTLED_AT, { x: 300 - 80, y: 400 })).toBe(true);
    expect(isBodyWithinReach(state, SETTLED_AT, { x: 480, y: 420 })).toBe(false);
    expect(isBodyWithinReach({ ...state, phase: "recovering" }, SETTLED_AT, besideBody)).toBe(false);
  });
});
