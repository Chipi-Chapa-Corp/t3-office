import * as THREE from "three";

export interface Crown {
  readonly center: THREE.Vector3;
  readonly radius: THREE.Vector3;
}

const outlook = new THREE.Vector3();
const sight = new THREE.Vector3();

export function crownOf(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): Crown {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return {
    center: new THREE.Vector3((min.x + max.x) / 2, THREE.MathUtils.lerp(min.y, max.y, 0.6), (min.z + max.z) / 2).applyMatrix4(matrix),
    radius: new THREE.Vector3().setFromMatrixScale(matrix).multiply(sight.subVectors(max, min)).multiplyScalar(0.45),
  };
}

export function coverOf({ center, radius }: Crown, eye: THREE.Vector3, focus: THREE.Vector3): number {
  outlook.subVectors(eye, center).divide(radius);
  sight.subVectors(focus, center).divide(radius).sub(outlook);
  const nearest = THREE.MathUtils.clamp(-outlook.dot(sight) / sight.lengthSq(), 0, 1);
  return 1 - THREE.MathUtils.smoothstep(outlook.addScaledVector(sight, nearest).length(), 0.8, 1.15);
}
