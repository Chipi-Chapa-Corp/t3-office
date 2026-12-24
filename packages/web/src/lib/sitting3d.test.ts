import { decodeLook, encodeLook, LOOK_OPTIONS } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { layDown } from "./knockdown3d.ts";
import { createSkeleton } from "./people/skeleton.ts";
import { lowerOnto } from "./sitting3d.ts";
import { SEAT_POSES, SWING_ROPE } from "./world/seatPoses.ts";
import { STILL } from "./world/sways.ts";

const middleOf = (a: THREE.Object3D, b: THREE.Object3D) => a.getWorldPosition(new THREE.Vector3()).lerp(b.getWorldPosition(new THREE.Vector3()), 0.5);

describe("sitting down", () => {
  it.each(LOOK_OPTIONS.height)("puts the hips of a person of %s height on the seat, in every pose", (height) => {
    const figure = createSkeleton(encodeLook({ ...decodeLook(""), height }));
    for (const [asset, [pose]] of Object.entries(SEAT_POSES)) {
      lowerOnto({ floor: 0, height: pose!.at[1], posture: pose!.posture }, figure, 0.7, STILL);
      figure.body.rotation.y = 0.7;
      layDown(figure.body, 0, false);
      figure.root.updateMatrixWorld(true);
      const hips = middleOf(figure.leftLeg, figure.rightLeg);
      const thigh = 0.16 * figure.root.scale.y;
      expect(Math.hypot(hips.x, hips.z), asset).toBeLessThan(thigh);
      expect(hips.y - pose!.at[1], asset).toBeGreaterThan(0);
      expect(hips.y - pose!.at[1], asset).toBeLessThan(thigh);
    }
  });

  it.each(LOOK_OPTIONS.height)("lets a person of %s height swing with both hands at the ropes", (height) => {
    const figure = createSkeleton(encodeLook({ ...decodeLook(""), height }));
    const { at, posture } = SEAT_POSES.swing![0]!;
    const [ahead, lift, lean] = [0.7, 0.15, -0.4];
    for (const arm of [figure.leftArm, figure.rightArm]) arm.rotation.x = posture.arm;
    for (const elbow of [figure.leftElbow, figure.rightElbow]) elbow.rotation.x = posture.elbow;
    lowerOnto({ floor: 0, height: at[1], posture }, figure, 0, { side: 0, ahead, lift, lean });
    layDown(figure.body, 0, false);
    figure.root.updateMatrixWorld(true);
    expect(middleOf(figure.leftLeg, figure.rightLeg).distanceTo(new THREE.Vector3(0, at[1] + lift, ahead))).toBeLessThan(0.18 * figure.root.scale.y);
    const rope = new THREE.Vector3(0, Math.cos(lean), Math.sin(lean));
    for (const [hand, side] of [[figure.leftHand, -1], [figure.rightHand, 1]] as const) {
      const reach = hand.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(side * SWING_ROPE, at[1] + lift, ahead - at[2]));
      expect(reach.addScaledVector(rope, -reach.dot(rope)).length()).toBeLessThan(0.05);
    }
  });
});
