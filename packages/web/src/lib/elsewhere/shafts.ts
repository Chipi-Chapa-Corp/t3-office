import * as THREE from "three";
import { createInstancedParticleMaterial } from "../particlePool3d.ts";
import { Sheets } from "../sheets.ts";
import { pyramid } from "../world/pyramid.ts";
import type { Shaft } from "./elsewhere.ts";

const SOFTNESS = [1, 0.82, 0.62, 0.44, 0.26] as const;
const [ray, start] = [new THREE.Vector3(), new THREE.Vector3()];
const matrix = new THREE.Matrix4();
const tone = new THREE.Color();

function acrossOf({ x, y, z }: THREE.Vector3): readonly [THREE.Vector3, THREE.Vector3] {
  const [alongX, alongY, alongZ] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  if (Math.abs(z) >= Math.max(Math.abs(x), Math.abs(y))) return [alongX, alongY];
  return Math.abs(y) >= Math.abs(x) ? [alongZ, alongX] : [alongY, alongZ];
}

export class Shafts {
  readonly root: THREE.Object3D;
  readonly #material = createInstancedParticleMaterial(false);
  readonly #sheets: Sheets;

  constructor(shafts: readonly Shaft[], stance: THREE.Matrix4) {
    this.#material.blending = THREE.AdditiveBlending;
    this.#sheets = new Sheets(pyramid(), this.#material, shafts.length * SOFTNESS.length);
    this.root = this.#sheets.mesh;
    shafts.forEach(({ from, to, wide, color, strength }, i) =>
      SOFTNESS.forEach((share, k) => {
        ray.set(...to).sub(start.set(...from));
        const [side, up] = acrossOf(ray);
        matrix.makeBasis(side.multiplyScalar(wide * share), up.multiplyScalar(wide * share), ray).setPosition(start).premultiply(stance);
        this.#sheets.lay(i * SOFTNESS.length + k, matrix, tone.set(color), strength / SOFTNESS.length);
      }),
    );
    this.#sheets.show(shafts.length * SOFTNESS.length);
  }

  dispose(): void {
    this.#sheets.dispose();
    this.#material.dispose();
  }
}
