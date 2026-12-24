import * as THREE from "three";

const HOP_SECONDS = 0.6;
const HOP_HEIGHT = 0.3;

interface Pose {
  readonly position: THREE.Vector3;
  readonly turn: THREE.Quaternion;
}

interface JointHop {
  readonly joint: THREE.Object3D;
  readonly standing: Pose;
  readonly seated: Pose;
}

const poseOf = ({ position, quaternion }: THREE.Object3D): Pose => ({
  position: position.clone(),
  turn: quaternion.clone(),
});

export class SeatHop {
  #seatedShare: number;
  readonly #walker: THREE.Object3D;
  readonly #joints: readonly JointHop[];

  constructor(walker: THREE.Object3D, seated: THREE.Object3D, seatedShare: 0 | 1) {
    this.#walker = walker;
    this.#seatedShare = seatedShare;
    seated.updateWorldMatrix(true, true);
    const seat: Pose = { position: new THREE.Vector3(), turn: new THREE.Quaternion() };
    seated.matrixWorld.decompose(seat.position, seat.turn, new THREE.Vector3());
    const joints: JointHop[] = [{ joint: walker, standing: poseOf(walker), seated: seat }];
    walker.traverse((joint) => {
      if (!joint.name.endsWith("Pivot")) return;
      const seatedJoint = seated.getObjectByName(joint.name);
      if (seatedJoint) joints.push({ joint, standing: poseOf(joint), seated: poseOf(seatedJoint) });
    });
    this.#joints = joints;
    this.#applyPose();
  }

  step(dt: number, target: 0 | 1): boolean {
    const step = dt / HOP_SECONDS;
    this.#seatedShare = Math.min(1, Math.max(0, this.#seatedShare + (target === 1 ? step : -step)));
    this.#applyPose();
    return this.#seatedShare === target;
  }

  #applyPose(): void {
    const share = this.#seatedShare * this.#seatedShare * (3 - 2 * this.#seatedShare);
    for (const { joint, standing, seated } of this.#joints) {
      joint.position.lerpVectors(standing.position, seated.position, share);
      joint.quaternion.slerpQuaternions(standing.turn, seated.turn, share);
    }
    this.#walker.position.y += Math.sin(Math.PI * share) * HOP_HEIGHT;
    this.#walker.updateMatrixWorld(true);
  }
}
