const STEPS = 32767;
const NORMAL_STEPS = 127;

const signOf = (value: number): number => (value < 0 ? -1 : 1);

export const stepFor = (reach: number): number => reach / STEPS;

export function roundPositions(positions: Float32Array, step: number): Int16Array<ArrayBuffer> {
  return Int16Array.from(positions, (value) => Math.round(value / step));
}

export function restorePositions(rounded: Int16Array, step: number): Float32Array<ArrayBuffer> {
  const positions = new Float32Array(rounded.length);
  for (let i = 0; i < rounded.length; i += 1) positions[i] = rounded[i]! * step;
  return positions;
}

export function foldNormals(normals: Float32Array): Int8Array<ArrayBuffer> {
  const folded = new Int8Array((normals.length / 3) * 2);
  for (let vertex = 0; vertex * 3 < normals.length; vertex += 1) {
    const [x, y, z] = normals.subarray(vertex * 3, vertex * 3 + 3) as unknown as [number, number, number];
    const sum = Math.abs(x) + Math.abs(y) + Math.abs(z);
    const [u, v] = [x / sum, y / sum];
    folded[vertex * 2] = Math.round(NORMAL_STEPS * (z < 0 ? (1 - Math.abs(v)) * signOf(u) : u));
    folded[vertex * 2 + 1] = Math.round(NORMAL_STEPS * (z < 0 ? (1 - Math.abs(u)) * signOf(v) : v));
  }
  return folded;
}

export function unfoldNormals(folded: Int8Array): Float32Array<ArrayBuffer> {
  const normals = new Float32Array((folded.length / 2) * 3);
  for (let vertex = 0; vertex * 2 < folded.length; vertex += 1) {
    const u = folded[vertex * 2]! / NORMAL_STEPS;
    const v = folded[vertex * 2 + 1]! / NORMAL_STEPS;
    const z = 1 - Math.abs(u) - Math.abs(v);
    const x = z < 0 ? (1 - Math.abs(v)) * signOf(u) : u;
    const y = z < 0 ? (1 - Math.abs(u)) * signOf(v) : v;
    const length = Math.sqrt(x * x + y * y + z * z);
    normals[vertex * 3] = x / length;
    normals[vertex * 3 + 1] = y / length;
    normals[vertex * 3 + 2] = z / length;
  }
  return normals;
}
