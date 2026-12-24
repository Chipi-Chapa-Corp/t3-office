import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Actor } from "../people/testing/actor.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { placeHelm, sitAboard } from "./aboard.ts";
import { MODELS, type ModelName } from "./models.ts";
import { Motor } from "./motor.ts";

const FULL_LOCK = 0.62;
const IN_THE_FIST = 0.035;

describe.each(Object.keys(MODELS) as ModelName[])("the driver of the %s", (model) => {
  it.each(Object.keys(LOOKS))("keeps both hands on the wheel from lock to lock in a %s", (dress) => {
    const motor = new Motor({ id: "motor:one", model, x: 3, z: -5, yaw: 0.7, paint: 0xffffff, key: null }, { x: 3, y: 0.1, z: -5, yaw: 0.7, pitch: 0.05, roll: -0.03 }, 0);
    const { skeleton, body, root } = new Actor(LOOKS[dress]!);
    root.position.set(3.2, 0, -5.1);
    const { helm } = motor.model;
    for (let steer = -FULL_LOCK; steer <= FULL_LOCK; steer += FULL_LOCK / 4) {
      motor.steer = steer;
      sitAboard(motor, 0, skeleton, body);
      root.updateMatrixWorld(true);
      const intoHelm = placeHelm(motor.body, helm, new THREE.Matrix4()).multiply(new THREE.Matrix4().makeRotationY(steer * helm.perSteer)).invert();
      for (const { hand } of body.arms) {
        const { x, y, z } = hand.getWorldPosition(new THREE.Vector3()).applyMatrix4(intoHelm);
        const away = helm.grip === "rim" ? Math.hypot(Math.hypot(x, z) - helm.radius, y) : Math.hypot(y, z);
        expect(away, `a hand is ${away.toFixed(3)} m off at ${steer.toFixed(2)}`).toBeLessThan(IN_THE_FIST);
      }
    }
  });
});
