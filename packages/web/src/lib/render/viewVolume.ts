import * as THREE from "three";

const PLANES = 6;
const projection = new THREE.Matrix4();

export class ViewVolume {
  readonly #planes = new Float64Array(PLANES * 4);
  readonly #seenBy = new Float64Array(16).fill(Number.NaN);

  follow(camera: THREE.Camera): boolean {
    const seen = projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const seenBy = this.#seenBy;
    let at = 0;
    while (at < 16 && seenBy[at] === seen[at]) at += 1;
    if (at === 16) return false;
    seenBy.set(seen);
    this.#placePlanes(seen);
    return true;
  }

  contains(spheres: Float32Array, index: number): boolean {
    const planes = this.#planes;
    const at = index * 4;
    const x = spheres[at]!;
    const y = spheres[at + 1]!;
    const z = spheres[at + 2]!;
    const reach = -spheres[at + 3]!;
    return (
      planes[0]! * x + planes[1]! * y + planes[2]! * z + planes[3]! >= reach &&
      planes[4]! * x + planes[5]! * y + planes[6]! * z + planes[7]! >= reach &&
      planes[8]! * x + planes[9]! * y + planes[10]! * z + planes[11]! >= reach &&
      planes[12]! * x + planes[13]! * y + planes[14]! * z + planes[15]! >= reach &&
      planes[16]! * x + planes[17]! * y + planes[18]! * z + planes[19]! >= reach &&
      planes[20]! * x + planes[21]! * y + planes[22]! * z + planes[23]! >= reach
    );
  }

  #placePlanes(m: readonly number[]): void {
    const planes = this.#planes;
    for (let plane = 0; plane < PLANES; plane += 1) {
      const row = plane >> 1;
      const sign = plane & 1 ? -1 : 1;
      const a = m[3]! + sign * m[row]!;
      const b = m[7]! + sign * m[4 + row]!;
      const c = m[11]! + sign * m[8 + row]!;
      const inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
      planes[plane * 4] = a * inverseLength;
      planes[plane * 4 + 1] = b * inverseLength;
      planes[plane * 4 + 2] = c * inverseLength;
      planes[plane * 4 + 3] = (m[15]! + sign * m[12 + row]!) * inverseLength;
    }
  }
}
