import * as THREE from "three";

export interface HeldMopVisuals {
  readonly root: THREE.Group;
  readonly pole: THREE.Mesh;
  readonly headGroup: THREE.Group;
  updateFromHands(
    rightHandLocal: THREE.Vector3,
    leftHandLocal: THREE.Vector3,
    floorTargetLocal?: THREE.Vector3 | null,
  ): void;
}

const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _top = new THREE.Vector3();
const _joint = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

const SWIVEL_Y = 0.058;

export function createHeldMopVisuals(): HeldMopVisuals {
  const root = new THREE.Group();
  root.name = "HeldMopRig";

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd9a45b,
    roughness: 0.58,
    metalness: 0.05,
  });
  const handleGripMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.42,
    metalness: 0.12,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.55,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.78,
  });
  const padMainMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.88,
    metalness: 0.02,
  });
  const padStripeMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.92,
    metalness: 0.02,
  });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 10), woodMat);
  pole.castShadow = true;
  root.add(pole);

  const gripCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.019, 0.12, 10),
    handleGripMat,
  );
  gripCap.position.set(0, 0.44, 0);
  pole.add(gripCap);

  const headGroup = new THREE.Group();

  const padW = 0.42;
  const padD = 0.16;
  const clothBase = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.028, padD), padMainMat);
  clothBase.position.y = 0.016;
  clothBase.castShadow = true;
  clothBase.receiveShadow = true;
  headGroup.add(clothBase);

  const nubGeo = new THREE.CapsuleGeometry(0.016, 0.044, 4, 6);
  nubGeo.rotateX(Math.PI / 2);
  for (let row = -1; row <= 1; row += 2) {
    for (let i = 0; i < 6; i += 1) {
      const t = i / 5 - 0.5;
      const nub = new THREE.Mesh(nubGeo, i % 2 === 0 ? padStripeMat : padMainMat);
      nub.position.set(t * (padW - 0.05), 0.015, row * (padD * 0.48));
      headGroup.add(nub);
    }
  }
  const sideNubGeo = new THREE.CapsuleGeometry(0.015, 0.036, 4, 6);
  sideNubGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    for (const zOff of [-0.036, 0.036] as const) {
      const nub = new THREE.Mesh(sideNubGeo, padStripeMat);
      nub.position.set(side * (padW * 0.5), 0.015, zOff);
      headGroup.add(nub);
    }
  }

  const plate = new THREE.Mesh(new THREE.BoxGeometry(padW - 0.05, 0.018, padD - 0.04), plateMat);
  plate.position.y = 0.036;
  plate.castShadow = true;
  headGroup.add(plate);

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.024, 0.052), metalMat);
  bracket.position.y = 0.052;
  headGroup.add(bracket);

  const swivelPin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.082, 8), metalMat);
  swivelPin.rotation.z = Math.PI / 2;
  swivelPin.position.y = SWIVEL_Y;
  headGroup.add(swivelPin);

  root.add(headGroup);
  root.visible = false;

  return {
    root,
    pole,
    headGroup,
    updateFromHands(rightHandLocal, leftHandLocal, floorTargetLocal) {
      if (floorTargetLocal) {
        _joint.set(floorTargetLocal.x, SWIVEL_Y, floorTargetLocal.z);
      } else {
        _dir.subVectors(leftHandLocal, rightHandLocal);
        const len = _dir.length();
        if (len < 0.02 || _dir.y >= -0.04) {
          _dir.set(0, -0.86, 0.51).normalize();
        } else {
          _dir.divideScalar(len);
        }
        const rawT = (SWIVEL_Y - rightHandLocal.y) / _dir.y;
        const clampedT = Math.max(0.35, Math.min(1.55, rawT));
        _joint.set(
          rightHandLocal.x + _dir.x * clampedT,
          SWIVEL_Y,
          rightHandLocal.z + _dir.z * clampedT,
        );
      }

      headGroup.position.set(_joint.x, 0, _joint.z);

      _dir.subVectors(rightHandLocal, _joint);
      const handDist = _dir.length();
      if (handDist < 0.05) {
        _dir.set(0, 1, 0);
      } else {
        _dir.divideScalar(handDist);
      }

      const horizLen = Math.hypot(_dir.x, _dir.z);
      if (horizLen > 0.02) {
        headGroup.rotation.y = Math.atan2(_dir.x, _dir.z);
      }

      const poleLen = Math.max(0.95, handDist + 0.24);
      _top.copy(_joint).addScaledVector(_dir, poleLen);
      _mid.addVectors(_joint, _top).multiplyScalar(0.5);
      _quat.setFromUnitVectors(_up, _dir);

      pole.position.copy(_mid);
      pole.quaternion.copy(_quat);
      pole.scale.set(1, poleLen, 1);
    },
  };
}
