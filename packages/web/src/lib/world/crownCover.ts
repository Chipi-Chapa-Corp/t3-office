import * as THREE from "three";

export interface Crown {
  readonly center: THREE.Vector3;
  readonly radius: THREE.Vector3;
  readonly foot: THREE.Vector3;
}

const outlook = new THREE.Vector3();
const sight = new THREE.Vector3();

export function crownOf(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): Crown {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return {
    center: new THREE.Vector3((min.x + max.x) / 2, THREE.MathUtils.lerp(min.y, max.y, 0.6), (min.z + max.z) / 2).applyMatrix4(matrix),
    radius: new THREE.Vector3().setFromMatrixScale(matrix).multiply(sight.subVectors(max, min)).multiplyScalar(0.45),
    foot: new THREE.Vector3().setFromMatrixPosition(matrix),
  };
}

export function coverOf({ center, radius }: Crown, eye: THREE.Vector3, focus: THREE.Vector3): number {
  outlook.subVectors(eye, center).divide(radius);
  sight.subVectors(focus, center).divide(radius).sub(outlook);
  const nearest = THREE.MathUtils.clamp(-outlook.dot(sight) / sight.lengthSq(), 0, 1);
  return 1 - THREE.MathUtils.smoothstep(outlook.addScaledVector(sight, nearest).length(), 1.1, 1.5);
}

export function trunkCoverOf({ foot, radius }: Crown, eye: THREE.Vector3, focus: THREE.Vector3): number {
  sight.subVectors(focus, eye);
  const reach = Math.sqrt(sight.x * sight.x + sight.z * sight.z);
  const along = ((foot.x - eye.x) * sight.x + (foot.z - eye.z) * sight.z) / reach;
  const beside = Math.abs((foot.x - eye.x) * sight.z - (foot.z - eye.z) * sight.x) / reach;
  const height = eye.y + (sight.y * along) / reach - foot.y;
  const isBefore = along > 0 ? 1 - THREE.MathUtils.smoothstep(along, reach - 0.4, reach - 0.1) : 0;
  return isBefore * (1 - THREE.MathUtils.smoothstep(beside, 0.6, 1.1)) * (1 - THREE.MathUtils.smoothstep(height, radius.y * 1.3, radius.y * 1.7));
}
