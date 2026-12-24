import { decodeLook, encodeLook, LOOK_OPTIONS } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createSkeleton } from "./people/skeleton.ts";
import { lowerOnto } from "./sitting3d.ts";
import { SEAT_POSES } from "./world/seatPoses.ts";
import { STILL } from "./world/sways.ts";

describe("sitting down", () => {
  it.each(LOOK_OPTIONS.height)("puts the hips of a person of %s height on the seat, in every pose", (height) => {
    const figure = createSkeleton(encodeLook({ ...decodeLook(""), height }));
    for (const [asset, [pose]] of Object.entries(SEAT_POSES)) {
      lowerOnto({ floor: 0, height: pose!.at[1], posture: pose!.posture }, figure, 0.7, STILL);
      figure.body.rotation.y = 0.7;
      figure.root.updateMatrixWorld(true);
      const hips = figure.leftLeg.getWorldPosition(new THREE.Vector3()).lerp(figure.rightLeg.getWorldPosition(new THREE.Vector3()), 0.5);
      const thigh = 0.16 * figure.root.scale.y;
      expect(Math.hypot(hips.x, hips.z), asset).toBeLessThan(thigh);
      expect(hips.y - pose!.at[1], asset).toBeGreaterThan(0);
      expect(hips.y - pose!.at[1], asset).toBeLessThan(thigh);
    }
  });
});
