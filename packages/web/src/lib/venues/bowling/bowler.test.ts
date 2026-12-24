import { defaultLook, encodeLook } from "@t3-office/protocol";
import { BALL_RADIUS } from "@t3-office/protocol/bowling";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createSkeleton } from "../../people/skeleton.ts";
import { ballInHands, bendBowler, SWING_ENDS } from "./bowler.ts";
import { SWING } from "./swing.ts";

function poseAt(second: number | null, yaw = 0) {
  const skeleton = createSkeleton(encodeLook(defaultLook("ann")));
  skeleton.body.rotation.y = yaw;
  const footOf = () => [skeleton.leftAnkle, skeleton.rightAnkle].map((ankle) => {
    ankle.updateWorldMatrix(true, false);
    return ankle.getWorldPosition(new THREE.Vector3());
  });
  const before = footOf();
  bendBowler(skeleton, second);
  return { before, after: footOf(), ball: ballInHands(skeleton, second, new THREE.Vector3()) };
}

const during = Array.from({ length: 50 }, (_, i) => (i / 49) * SWING_ENDS);

describe("the bowler's body", () => {
  it("keeps both feet where they stand, whichever way it faces", () => {
    for (const yaw of [0, 2.5]) {
      const furthest = Math.max(...during.flatMap((second) => {
        const { before, after } = poseAt(second, yaw);
        return after.map((foot, i) => foot.distanceTo(before[i]!));
      }));
      expect(furthest).toBeLessThan(0.02);
    }
  });

  it("carries the ball where its own eyes see it and swings it through low, never into the floor", () => {
    const carried = poseAt(null).ball;
    expect(carried.z).toBeGreaterThan(0.4);
    expect(carried.y).toBeGreaterThan(1.3);
    const lowest = Math.min(...during.filter((second) => second < SWING.until).map((second) => poseAt(second).ball.y));
    expect(lowest).toBeGreaterThan(BALL_RADIUS);
    expect(poseAt(SWING.best).ball.y).toBeLessThan(lowest + 0.08);
    expect(poseAt(SWING.back).ball.z).toBeLessThan(-0.2);
  });
});
