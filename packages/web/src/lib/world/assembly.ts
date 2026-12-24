import type { Matrix4 } from "three";
import { type PackedGeometry, packIndex, TO_UNIT } from "./kitFormat.ts";

export interface Part {
  readonly geometry: PackedGeometry;
  readonly matrix: Matrix4 | null;
}

function lay(position: Int16Array, normal: Int8Array, { elements: m }: Matrix4): void {
  for (let i = 0; i < position.length; i += 4) {
    const [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
    const [nx, ny, nz] = [normal[i]!, normal[i + 1]!, normal[i + 2]!];
    for (let axis = 0; axis < 3; axis += 1) {
      const [a, b, c] = [m[axis]!, m[axis + 4]!, m[axis + 8]!];
      position[i + axis] = Math.round(a * x + b * y + c * z + m[axis + 12]! * TO_UNIT);
      normal[i + axis] = Math.round(a * nx + b * ny + c * nz);
    }
  }
}

export function assemble(parts: readonly Part[]): PackedGeometry {
  const numbers = parts.reduce((sum, { geometry }) => sum + geometry.position.length, 0);
  const [position, normal, tone] = [new Int16Array(numbers), new Int8Array(numbers), new Uint8Array(numbers)];
  const index = new Uint32Array(parts.reduce((sum, { geometry }) => sum + geometry.index.length, 0));
  let [at, corner] = [0, 0];
  for (const { geometry, matrix } of parts) {
    const end = at + geometry.position.length;
    position.set(geometry.position, at);
    normal.set(geometry.normal, at);
    tone.set(geometry.tone, at);
    if (matrix) lay(position.subarray(at, end), normal.subarray(at, end), matrix);
    for (const vertex of geometry.index) {
      index[corner] = vertex + at / 4;
      corner += 1;
    }
    at = end;
  }
  return { position, normal, tone, index: packIndex(index, numbers / 4) };
}
