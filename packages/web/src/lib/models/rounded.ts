const STEPS = 32767;
const NORMAL_STEPS = 127;

const signOf = (value: number): number => (value < 0 ? -1 : 1);
const as16Bits = (sum: number): number => (sum << 16) >> 16;
const as8Bits = (sum: number): number => (sum << 24) >> 24;

export const stepFor = (reach: number): number => reach / STEPS;

export function roundPositions(positions: Float32Array, step: number): Int16Array<ArrayBuffer> {
  return Int16Array.from(positions, (value) => Math.round(value / step));
}

export function restorePositions(columns: Int16Array, step: number): Float32Array<ArrayBuffer> {
  const positions = new Float32Array(columns.length);
  const count = columns.length / 3;
  let [x, y, z] = [0, 0, 0];
  for (let vertex = 0; vertex < count; vertex += 1) {
    x += columns[vertex]!;
    y += columns[count + vertex]!;
    z += columns[count * 2 + vertex]!;
    positions[vertex * 3] = as16Bits(x) * step;
    positions[vertex * 3 + 1] = as16Bits(y) * step;
    positions[vertex * 3 + 2] = as16Bits(z) * step;
  }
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

export function unfoldNormals(columns: Int8Array): Float32Array<ArrayBuffer> {
  const count = columns.length / 2;
  const normals = new Float32Array(count * 3);
  let [first, second] = [0, 0];
  for (let vertex = 0; vertex < count; vertex += 1) {
    first += columns[vertex]!;
    second += columns[count + vertex]!;
    const u = as8Bits(first) / NORMAL_STEPS;
    const v = as8Bits(second) / NORMAL_STEPS;
    const z = 1 - Math.abs(u) - Math.abs(v);
    const x = z < 0 ? (1 - Math.abs(v)) * signOf(u) : u;
    const y = z < 0 ? (1 - Math.abs(u)) * signOf(v) : v;
    const shrink = 1 / Math.sqrt(x * x + y * y + z * z);
    normals[vertex * 3] = x * shrink;
    normals[vertex * 3 + 1] = y * shrink;
    normals[vertex * 3 + 2] = z * shrink;
  }
  return normals;
}
