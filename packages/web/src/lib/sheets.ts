import * as THREE from "three";

export class Sheets {
  readonly mesh: THREE.InstancedMesh;
  readonly #opacity: THREE.InstancedBufferAttribute | null;
  readonly #faded = new THREE.Color();

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, most: number) {
    this.#opacity = shape.hasAttribute("aOpacity") ? null : new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    if (this.#opacity) shape.setAttribute("aOpacity", this.#opacity);
    this.mesh = new THREE.InstancedMesh(shape, material, most);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  lay(i: number, matrix: THREE.Matrix4, color: THREE.Color, opacity: number): void {
    this.mesh.setMatrixAt(i, matrix);
    if (this.#opacity) this.#opacity.setX(i, opacity);
    this.mesh.setColorAt(i, this.#opacity ? color : this.#faded.copy(color).multiplyScalar(opacity));
  }

  show(count: number): void {
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
    if (this.#opacity) this.#opacity.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
