import * as THREE from "three";

const ACTOR_CENTER_HEIGHT = 1;
const ACTOR_REACH = 3.5;

export class CameraView {
  readonly #frustum = new THREE.Frustum();
  readonly #projection = new THREE.Matrix4();
  readonly #actor = new THREE.Sphere(new THREE.Vector3(), ACTOR_REACH);

  update(camera: THREE.Camera): void {
    this.#projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.#frustum.setFromProjectionMatrix(this.#projection);
  }

  seesActorAt(x: number, z: number): boolean {
    this.#actor.center.set(x, ACTOR_CENTER_HEIGHT, z);
    return this.#frustum.intersectsSphere(this.#actor);
  }
}
