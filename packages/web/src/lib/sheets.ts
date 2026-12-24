import * as THREE from "three";

export class Sheets {
  readonly mesh: THREE.InstancedMesh;
  readonly #opacity: THREE.InstancedBufferAttribute;

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, most: number) {
    this.#opacity = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    this.mesh = new THREE.InstancedMesh(shape.setAttribute("aOpacity", this.#opacity), material, most);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  lay(i: number, matrix: THREE.Matrix4, color: THREE.Color, opacity: number): void {
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.setColorAt(i, color);
    this.#opacity.setX(i, opacity);
  }

  show(count: number): void {
    this.mesh.count = count;
    for (const buffer of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.#opacity]) buffer.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
