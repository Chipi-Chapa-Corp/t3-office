import * as THREE from "three";
import { cloneModel } from "./modelLoader.ts";

export interface HeldMopVisuals {
  readonly root: THREE.Group;
  updateFromHands(
    rightHandLocal: THREE.Vector3,
    leftHandLocal: THREE.Vector3,
    floorTargetLocal?: THREE.Vector3 | null,
    carryMode?: boolean,
  ): void;
}

const _dir = new THREE.Vector3();
const _joint = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

const SWIVEL_Y = 0.058;
export const FIXED_MOP_POLE_LENGTH = 1.35;
const MAX_HAND_TO_JOINT_DIST = 1.1;

export function createHeldMopVisuals(): HeldMopVisuals {
  const root = new THREE.Group();
  root.name = "HeldMopRig";

  const mopPivot = cloneModel("janitor/mop_held") ?? new THREE.Group();
  root.add(mopPivot);
  root.visible = false;

  return {
    root,
    updateFromHands(rightHandLocal, leftHandLocal, floorTargetLocal, carryMode = false) {
      if (carryMode) {
        _dir.set(-0.08, 0.94, -0.33).normalize();
        _joint.copy(rightHandLocal).addScaledVector(_dir, -0.76);
        if (_joint.y < SWIVEL_Y + 0.08) {
          _joint.y = SWIVEL_Y + 0.08;
        }
        _quat.setFromUnitVectors(_up, _dir);
        mopPivot.position.set(_joint.x, _joint.y - SWIVEL_Y, _joint.z);
        mopPivot.quaternion.copy(_quat);
        mopPivot.scale.set(1, 1, 1);
        return;
      }

      if (floorTargetLocal) {
        _joint.set(floorTargetLocal.x, SWIVEL_Y, floorTargetLocal.z);
      } else {
        _dir.subVectors(leftHandLocal, rightHandLocal);
        const len = _dir.length();
        if (len < 0.02 || _dir.y >= -0.06) {
          _dir.set(0, -0.86, 0.51).normalize();
        } else {
          _dir.divideScalar(len);
        }
        const rawT = (SWIVEL_Y - rightHandLocal.y) / _dir.y;
        const clampedT = Math.max(0.35, Math.min(MAX_HAND_TO_JOINT_DIST, rawT));
        _joint.set(
          rightHandLocal.x + _dir.x * clampedT,
          SWIVEL_Y,
          rightHandLocal.z + _dir.z * clampedT,
        );
      }

      const dx = _joint.x - rightHandLocal.x;
      const dz = _joint.z - rightHandLocal.z;
      const dy = rightHandLocal.y - SWIVEL_Y;
      const maxHoriz = Math.sqrt(
        Math.max(0.04, MAX_HAND_TO_JOINT_DIST * MAX_HAND_TO_JOINT_DIST - dy * dy),
      );
      const horizDist = Math.hypot(dx, dz);
      if (horizDist > maxHoriz) {
        const s = maxHoriz / horizDist;
        _joint.x = rightHandLocal.x + dx * s;
        _joint.z = rightHandLocal.z + dz * s;
      }

      _dir.subVectors(rightHandLocal, _joint);
      const handDist = _dir.length();
      if (handDist < 0.05) {
        _dir.set(0, 1, 0);
      } else {
        _dir.divideScalar(handDist);
      }

      _quat.setFromUnitVectors(_up, _dir);
      mopPivot.position.set(_joint.x, 0.02, _joint.z);
      mopPivot.quaternion.copy(_quat);
      mopPivot.scale.set(1, 1, 1);
    },
  };
}
