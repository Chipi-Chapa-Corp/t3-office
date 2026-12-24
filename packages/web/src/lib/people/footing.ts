import * as THREE from "three";
import { type Leg, bendLeg } from "../gait3d.ts";

const NEAR_ENOUGH = 0.02;
const STEP = { seconds: 0.2, lift: 0.045, liftPerMetre: 0.14 } as const;

const [wanted, reached] = [new THREE.Vector3(), new THREE.Vector3()];
const correction = new THREE.Quaternion();

export function placeAnkle(leg: Leg, ankleFromHip: THREE.Vector3, deepestKnee?: number): THREE.Vector3 {
  const { hip, knee, ankle } = leg;
  bendLeg(leg, ankleFromHip, deepestKnee);
  wanted.copy(ankleFromHip).normalize();
  reached.copy(ankle.position).applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(hip.quaternion).normalize();
  hip.quaternion.premultiply(correction.setFromUnitVectors(reached, wanted));
  hip.rotation.reorder("XYZ");
  return wanted;
}

export function liftOf(metres: number, share: number): number {
  return (STEP.lift + metres * STEP.liftPerMetre) * Math.sin(Math.PI * share);
}

export class SteppingFoot {
  readonly at = new THREE.Vector3();
  readonly #from = new THREE.Vector3();
  #share = 1;

  get isPlanted(): boolean {
    return this.#share === 1;
  }

  stand(at: THREE.Vector3): void {
    this.at.copy(at);
    this.#share = 1;
  }

  step(target: THREE.Vector3, mayLift: boolean, dt: number): void {
    if (this.isPlanted) {
      if (!mayLift || this.at.distanceTo(target) < NEAR_ENOUGH) return;
      this.#from.copy(this.at);
      this.#share = 0;
    }
    this.#share = Math.min(1, this.#share + dt / STEP.seconds);
    this.at.lerpVectors(this.#from, target, THREE.MathUtils.smoothstep(this.#share, 0, 1));
    this.at.y += liftOf(this.#from.distanceTo(target), this.#share);
  }
}
