import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  type AnimatedDoubleDoor,
  stepAnimatedDoubleDoor,
} from "./office3dBuilder.ts";

function createTestWestDoor(): AnimatedDoubleDoor {
  const rotY = Math.PI / 2;
  const leftPivot = new THREE.Group();
  const rightPivot = new THREE.Group();
  leftPivot.rotation.y = rotY;
  rightPivot.rotation.y = rotY;
  return {
    id: "west-park-door",
    cx: 0,
    cz: 10,
    rotY,
    spanW: 2.2,
    maxOpenRad: 1.42,
    leftPivot,
    rightPivot,
    currentAngle: 0,
    holdOpenSec: 0,
    lastSwingDir: -1,
  };
}

describe("stepAnimatedDoubleDoor", () => {
  it("swings outward when an agent exits the office and smoothly closes once cleared", () => {
    const door = createTestWestDoor();

    for (let i = 0; i < 20; i += 1) {
      stepAnimatedDoubleDoor(door, [{ x: 0.8, y: 0, z: 10, vx: -1, vz: 0 }], 0.016);
    }

    expect(door.currentAngle).toBeLessThan(-1.2);
    expect(door.leftPivot.rotation.y).toBeGreaterThan(door.rotY + 1.2);
    expect(door.rightPivot.rotation.y).toBeLessThan(door.rotY - 1.2);

    for (let i = 0; i < 150; i += 1) {
      stepAnimatedDoubleDoor(door, [{ x: -12, y: 0, z: 10, vx: -1, vz: 0 }], 0.016);
    }

    expect(door.currentAngle).toBe(0);
    expect(door.leftPivot.rotation.y).toBeCloseTo(door.rotY, 5);
    expect(door.rightPivot.rotation.y).toBeCloseTo(door.rotY, 5);
  });

  it("swings inward when an agent enters from the park", () => {
    const door = createTestWestDoor();

    for (let i = 0; i < 20; i += 1) {
      stepAnimatedDoubleDoor(door, [{ x: -1.1, y: 0, z: 10, vx: 1, vz: 0 }], 0.016);
    }

    expect(door.currentAngle).toBeGreaterThan(1.2);
    expect(door.leftPivot.rotation.y).toBeLessThan(door.rotY - 1.2);
    expect(door.rightPivot.rotation.y).toBeGreaterThan(door.rotY + 1.2);
  });

  it("never snaps to the opposite side when an actor reverses direction while the door is already open", () => {
    const door = createTestWestDoor();

    for (let i = 0; i < 20; i += 1) {
      stepAnimatedDoubleDoor(door, [{ x: 0.8, y: 0, z: 10, vx: -1, vz: 0 }], 0.016);
    }
    expect(door.currentAngle).toBeLessThan(-1.2);

    for (let i = 0; i < 15; i += 1) {
      stepAnimatedDoubleDoor(door, [{ x: 0.9, y: 0, z: 10, vx: 1.5, vz: 0 }], 0.016);
    }
    expect(door.currentAngle).toBeLessThan(-1.2);
  });
});
