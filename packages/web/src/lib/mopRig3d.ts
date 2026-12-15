import * as THREE from "three";
import { cloneModel } from "./modelLoader.ts";

export interface HeldMopVisuals {
  readonly root: THREE.Group;
  readonly pole: THREE.Object3D;
  readonly headGroup: THREE.Group;
  updateFromHands(
    rightHandLocal: THREE.Vector3,
    leftHandLocal: THREE.Vector3,
    floorTargetLocal?: THREE.Vector3 | null,
    carryMode?: boolean,
  ): void;
}

const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _top = new THREE.Vector3();
const _joint = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

const SWIVEL_Y = 0.058;
export const FIXED_MOP_POLE_LENGTH = 1.35;
const MAX_HAND_TO_JOINT_DIST = 1.1;

export function createHeldMopVisuals(): HeldMopVisuals {
  const root = new THREE.Group();
  root.name = "HeldMopRig";

  const glbMop = cloneModel("janitor/mop_held");
  const headGroup = new THREE.Group();

  let pole: THREE.Object3D;
  let usingGlb = false;

  if (glbMop) {
    usingGlb = true;
    pole = glbMop;
    root.add(glbMop);
    root.add(headGroup);
  } else {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xa67346,
      roughness: 0.62,
      metalness: 0.04,
    });
    const handleGripMat = new THREE.MeshStandardMaterial({
      color: 0x5c3d28,
      roughness: 0.72,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc2954b,
      roughness: 0.34,
      metalness: 0.82,
    });
    const padMainMat = new THREE.MeshStandardMaterial({
      color: 0xe6dcc8,
      roughness: 0.9,
      metalness: 0.02,
    });

    const poleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.017, FIXED_MOP_POLE_LENGTH, 10),
      woodMat,
    );
    poleMesh.castShadow = true;
    const gripCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.019, 0.16, 10),
      handleGripMat,
    );
    gripCap.position.set(0, FIXED_MOP_POLE_LENGTH * 0.5 - 0.08, 0);
    poleMesh.add(gripCap);
    pole = poleMesh;
    root.add(poleMesh);

    const clothBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.032, 0.16), padMainMat);
    clothBase.position.y = 0.018;
    clothBase.castShadow = true;
    headGroup.add(clothBase);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.045, 10), brassMat);
    collar.position.y = 0.042;
    headGroup.add(collar);
    root.add(headGroup);
  }

  root.visible = false;

  return {
    root,
    pole,
    headGroup,
    updateFromHands(rightHandLocal, leftHandLocal, floorTargetLocal, carryMode = false) {
      if (carryMode) {
        _dir.set(-0.08, 0.94, -0.33).normalize();
        _joint.copy(rightHandLocal).addScaledVector(_dir, -0.76);
        if (_joint.y < SWIVEL_Y + 0.08) {
          _joint.y = SWIVEL_Y + 0.08;
        }
        _quat.setFromUnitVectors(_up, _dir);
        if (usingGlb) {
          pole.position.set(_joint.x, _joint.y - SWIVEL_Y, _joint.z);
          pole.quaternion.copy(_quat);
          pole.scale.set(1, 1, 1);
        } else {
          headGroup.position.set(_joint.x, _joint.y - SWIVEL_Y, _joint.z);
          headGroup.rotation.set(0.28, 0, 0);
          _top.copy(_joint).addScaledVector(_dir, FIXED_MOP_POLE_LENGTH);
          _mid.addVectors(_joint, _top).multiplyScalar(0.5);
          pole.position.copy(_mid);
          pole.quaternion.copy(_quat);
          pole.scale.set(1, 1, 1);
        }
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
      if (usingGlb) {
        pole.position.set(_joint.x, 0, _joint.z);
        pole.quaternion.copy(_quat);
        pole.scale.set(1, 1, 1);
      } else {
        headGroup.position.set(_joint.x, 0, _joint.z);
        headGroup.rotation.set(0, 0, 0);
        const horizLen = Math.hypot(_dir.x, _dir.z);
        if (horizLen > 0.02) {
          headGroup.rotation.y = Math.atan2(_dir.x, _dir.z);
        }
        _top.copy(_joint).addScaledVector(_dir, FIXED_MOP_POLE_LENGTH);
        _mid.addVectors(_joint, _top).multiplyScalar(0.5);
        pole.position.copy(_mid);
        pole.quaternion.copy(_quat);
        pole.scale.set(1, 1, 1);
      }
    },
  };
}
