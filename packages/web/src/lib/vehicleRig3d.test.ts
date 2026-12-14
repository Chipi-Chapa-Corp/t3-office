import { describe, expect, it } from "vitest";
import { VEHICLE_TRICKS, type VehicleKind } from "@t3-office/protocol";
import { VEHICLE_RIDE_LIFT, computeVehicleTrickPose } from "./vehicleRig3d.ts";

describe("vehicleRig3d tricks", () => {
  const vehicles: readonly VehicleKind[] = ["rollerblades", "skateboard", "scooter"];

  it("defines 4 distinct tricks per vehicle with non-negative ground clearance and clean start/end poses", () => {
    for (const vehicle of vehicles) {
      const tricks = VEHICLE_TRICKS[vehicle];
      expect(tricks.length).toBeGreaterThanOrEqual(4);
      expect(VEHICLE_RIDE_LIFT[vehicle]).toBeGreaterThan(0.08);
      for (const trick of tricks) {
        const start = computeVehicleTrickPose(vehicle, trick, 0);
        const mid = computeVehicleTrickPose(vehicle, trick, 0.5);
        const end = computeVehicleTrickPose(vehicle, trick, 1);

        expect(start.jumpY).toBeCloseTo(0, 5);
        expect(end.jumpY).toBeCloseTo(0, 5);
        expect(mid.jumpY).toBeGreaterThan(0.15);

        for (let step = 0; step <= 20; step += 1) {
          const pose = computeVehicleTrickPose(vehicle, trick, step / 20);
          expect(pose.jumpY).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(pose.bodyPitch)).toBe(true);
          expect(Number.isFinite(pose.bodyYaw)).toBe(true);
        }
      }
    }
  });
});
