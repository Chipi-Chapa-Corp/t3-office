import type * as THREE from "three";

export function staysWithParent({ position, quaternion, scale }: THREE.Object3D): boolean {
  return (
    position.x === 0 &&
    position.y === 0 &&
    position.z === 0 &&
    quaternion.x === 0 &&
    quaternion.y === 0 &&
    quaternion.z === 0 &&
    scale.x === 1 &&
    scale.y === 1 &&
    scale.z === 1
  );
}

export function copyAffine(out: number[], from: readonly number[]): void {
  for (let at = 0; at < 15; at += 1) out[at] = from[at]!;
}

export function composeAffine(
  out: number[],
  parent: readonly number[],
  position: THREE.Vector3,
  { x, y, z, w }: THREE.Quaternion,
  scale: THREE.Vector3,
): void {
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  const { x: sx, y: sy, z: sz } = scale;
  writeProduct(
    out,
    parent,
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    position.x,
    position.y,
    position.z,
  );
}

export function multiplyAffine(out: number[], parent: readonly number[], m: readonly number[]): void {
  writeProduct(out, parent, m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!, m[12]!, m[13]!, m[14]!);
}

function writeProduct(
  out: number[],
  parent: readonly number[],
  a0: number,
  a1: number,
  a2: number,
  b0: number,
  b1: number,
  b2: number,
  c0: number,
  c1: number,
  c2: number,
  t0: number,
  t1: number,
  t2: number,
): void {
  for (let row = 0; row < 3; row += 1) {
    const x = parent[row]!;
    const y = parent[4 + row]!;
    const z = parent[8 + row]!;
    out[row] = x * a0 + y * a1 + z * a2;
    out[4 + row] = x * b0 + y * b1 + z * b2;
    out[8 + row] = x * c0 + y * c1 + z * c2;
    out[12 + row] = x * t0 + y * t1 + z * t2 + parent[12 + row]!;
  }
}
