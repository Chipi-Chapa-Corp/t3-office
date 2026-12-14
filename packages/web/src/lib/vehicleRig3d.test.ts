import { describe, expect, it } from "vitest";
import { VEHICLE_TRICKS, type VehicleKind } from "@t3-office/protocol";
import {
  VEHICLE_RIDE_LIFT,
  computeTrickComCompensationY,
  computeVehicleTrickPose,
} from "./vehicleRig3d.ts";

describe("vehicleRig3d tricks", () => {
  it("provides clean, ground-clearance-safe trick poses for every vehicle without clipping through the floor", () => {
    const vehicles: VehicleKind[] = ["rollerblades", "skateboard", "scooter"];
    for (const v of vehicles) {
      expect(VEHICLE_RIDE_LIFT[v]).toBeGreaterThan(0.05);
      const tricks = VEHICLE_TRICKS[v];
      expect(tricks.length).toBeGreaterThanOrEqual(4);
      for (const trick of tricks) {
        const start = computeVehicleTrickPose(v, trick, 0);
        const mid = computeVehicleTrickPose(v, trick, 0.5);
        const end = computeVehicleTrickPose(v, trick, 1);
        expect(start.jumpY).toBeCloseTo(0, 5);
        expect(mid.jumpY).toBeGreaterThan(0.3);
        expect(end.jumpY).toBeCloseTo(0, 5);

        for (let step = 0; step <= 100; step += 1) {
          const p = step / 100;
          const pose = computeVehicleTrickPose(v, trick, p);
          const pivotY = VEHICLE_RIDE_LIFT[v] + pose.jumpY + computeTrickComCompensationY(pose);
          const cosPR = Math.cos(pose.bodyPitch) * Math.cos(pose.bodyRoll);
          const headY = pivotY + 1.68 * cosPR;
          const feetY = pivotY;
          expect(headY).toBeGreaterThanOrEqual(0);
          expect(feetY).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
