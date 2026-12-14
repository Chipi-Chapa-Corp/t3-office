import * as THREE from "three";

export interface HeldMopVisuals {
  readonly root: THREE.Group;
  readonly pole: THREE.Mesh;
  readonly clamp: THREE.Mesh;
  readonly headGroup: THREE.Group;
  updateFromHands(rightHandLocal: THREE.Vector3, leftHandLocal: THREE.Vector3): void;
}

const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _top = new THREE.Vector3();
const _head = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

export function createHeldMopVisuals(): HeldMopVisuals {
  const root = new THREE.Group();
  root.name = "HeldMopRig";

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd6a15c,
    roughness: 0.62,
    metalness: 0.06,
  });
  const handleCapMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.45,
    metalness: 0.15,
  });
  const clampMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.7,
  });
  const cottonMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.92,
    metalness: 0.02,
  });
  const wetTipMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.55,
    metalness: 0.05,
  });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1, 10), woodMat);
  pole.castShadow = true;
  root.add(pole);

  const gripCap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.019, 0.09, 10), handleCapMat);
  gripCap.position.set(0, 0.5, 0);
  pole.add(gripCap);

  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.065), clampMat);
  clamp.castShadow = true;
  root.add(clamp);

  const headGroup = new THREE.Group();
  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.065, 14), cottonMat);
  basePad.position.y = 0.032;
  basePad.castShadow = true;
  basePad.receiveShadow = true;
  headGroup.add(basePad);

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const strand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.024, 0.085, 4, 6),
      i % 2 === 0 ? cottonMat : wetTipMat,
    );
    strand.rotation.z = Math.PI / 2;
    strand.rotation.y = a;
    strand.position.set(Math.cos(a) * 0.125, 0.026, Math.sin(a) * 0.125);
    headGroup.add(strand);
  }
  root.add(headGroup);
  root.visible = false;

  return {
    root,
    pole,
    clamp,
    headGroup,
    updateFromHands(rightHandLocal, leftHandLocal) {
      _dir.subVectors(leftHandLocal, rightHandLocal);
      const len = _dir.length();
      if (len < 0.02 || _dir.y >= -0.02) {
        _dir.set(0, -0.88, 0.47).normalize();
      } else {
        _dir.divideScalar(len);
      }
      const tFloor = Math.max(0.25, Math.min(1.85, (0.045 - rightHandLocal.y) / _dir.y));
      _head.copy(rightHandLocal).addScaledVector(_dir, tFloor);
      _head.y = Math.max(0.03, _head.y);
      _top.copy(rightHandLocal).addScaledVector(_dir, -0.26);

      const poleLen = Math.max(0.6, _top.distanceTo(_head));
      _mid.addVectors(_top, _head).multiplyScalar(0.5);
      _dir.subVectors(_top, _head).normalize();
      _quat.setFromUnitVectors(_up, _dir);

      pole.position.copy(_mid);
      pole.quaternion.copy(_quat);
      pole.scale.set(1, poleLen, 1);

      clamp.position.copy(_head).addScaledVector(_dir, 0.045);
      clamp.quaternion.copy(_quat);

      headGroup.position.set(_head.x, 0.0, _head.z);
    },
  };
}
