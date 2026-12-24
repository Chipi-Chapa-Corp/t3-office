import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createSkeleton, mimic } from "./skeleton.ts";

const LOOK = "";

function facingOf({ root, head }: ReturnType<typeof createSkeleton>): number {
  root.updateMatrixWorld(true);
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld);
  return Math.atan2(ahead.x, ahead.z);
}

describe("a double of somebody", () => {
  it("faces where the double stands facing, whichever way the original has turned", () => {
    for (const turned of [-2.4, 0, 1.78, 3]) {
      for (const own of [-1, 0.6]) {
        const [original, copy] = [createSkeleton(LOOK), createSkeleton(LOOK)];
        original.body.rotation.y = turned;
        copy.root.rotation.y = own;
        mimic(original, copy);
        expect(facingOf(copy)).toBeCloseTo(own);
      }
    }
  });

  it("nods, leans and lifts an arm with the original", () => {
    const [original, copy] = [createSkeleton(LOOK), createSkeleton(LOOK)];
    original.body.rotation.y = 2;
    original.head.rotation.x = 0.4;
    original.leftArm.rotation.z = 1.2;
    mimic(original, copy);
    expect(copy.head.rotation.x).toBeCloseTo(0.4);
    expect(copy.leftArm.rotation.z).toBeCloseTo(1.2);
  });
});
