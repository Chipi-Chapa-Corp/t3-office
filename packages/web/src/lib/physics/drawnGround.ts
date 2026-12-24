import * as THREE from "three";

export type GroundSampler = (x: number, z: number) => number | null;

const BUCKET = 2;
const ROW_STRIDE = 65_536;

function bucketKey(x: number, z: number): number {
  return Math.floor(z / BUCKET) * ROW_STRIDE + Math.floor(x / BUCKET);
}

export function createGroundSampler(meshes: readonly THREE.Mesh[]): GroundSampler {
  const buckets = new Map<number, number[]>();
  const matrix = new THREE.Matrix4();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const [a, b, c] = corners;

  const addTriangle = () => {
    const area = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(area) < 1e-9) return;
    const triangle = [
      (b.z - c.z) / area,
      (c.x - b.x) / area,
      (c.z - a.z) / area,
      (a.x - c.x) / area,
      c.x,
      c.z,
      a.y,
      b.y,
      c.y,
    ];
    for (let z = Math.floor(Math.min(a.z, b.z, c.z) / BUCKET); z * BUCKET <= Math.max(a.z, b.z, c.z); z += 1) {
      for (let x = Math.floor(Math.min(a.x, b.x, c.x) / BUCKET); x * BUCKET <= Math.max(a.x, b.x, c.x); x += 1) {
        const key = z * ROW_STRIDE + x;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(...triangle);
        else buckets.set(key, triangle.slice());
      }
    }
  };

  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    const position = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let instance = 0; instance < (mesh instanceof THREE.InstancedMesh ? mesh.count : 1); instance += 1) {
      matrix.identity();
      if (mesh instanceof THREE.InstancedMesh) mesh.getMatrixAt(instance, matrix);
      matrix.premultiply(mesh.matrixWorld);
      for (let i = 0; i < count; i += 3) {
        corners.forEach((corner, k) => {
          corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix);
        });
        addTriangle();
      }
    }
  }

  return (x, z) => {
    const bucket = buckets.get(bucketKey(x, z));
    if (!bucket) return null;
    let highest: number | null = null;
    for (let i = 0; i < bucket.length; i += 9) {
      const fromX = x - bucket[i + 4]!;
      const fromZ = z - bucket[i + 5]!;
      const u = bucket[i]! * fromX + bucket[i + 1]! * fromZ;
      const v = bucket[i + 2]! * fromX + bucket[i + 3]! * fromZ;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const height = u * bucket[i + 6]! + v * bucket[i + 7]! + (1 - u - v) * bucket[i + 8]!;
      if (highest === null || height > highest) highest = height;
    }
    return highest;
  };
}
