import * as THREE from "three";
import { createInstancedParticleMaterial } from "../particlePool3d.ts";
import { Sheets } from "../sheets.ts";
import { pyramid } from "../world/pyramid.ts";
import type { Shaft } from "./elsewhere.ts";

const SOFTNESS = [1, 0.82, 0.62, 0.44, 0.26] as const;
const matrix = new THREE.Matrix4();
const tone = new THREE.Color();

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
        const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
        matrix.set(wide * share, 0, x, from[0], 0, wide * share, y, from[1], 0, 0, z, from[2], 0, 0, 0, 1).premultiply(stance);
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
