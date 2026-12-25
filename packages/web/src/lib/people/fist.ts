import * as THREE from "three";
import type { BearerBody } from "../things/bearerBody.ts";
import { type ArmPose, poseArm } from "./armPose.ts";

const IN_THE_FIST = new THREE.Vector3(0.02, -0.011, 0.008);
const GRASPS = 5;
const CLOSED = 1.25;
const [wrist, fist, held] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export function closeFistAt(body: BearerBody, hold: THREE.Vector3, grasp: Omit<ArmPose, "at">, share: number): void {
  const [right] = body.arms;
  if (share > 0) {
    wrist.copy(hold);
    for (let pass = 0; pass < GRASPS; pass += 1) {
      body.gait.spine.updateWorldMatrix(true, false);
      poseArm(body, -1, { ...grasp, at: body.gait.spine.worldToLocal(fist.copy(wrist)).toArray() }, share, null);
      right.hand.updateWorldMatrix(true, false);
      wrist.add(hold).sub(fistOf(body, held));
    }
  }
  right.fingers.rotation.z = CLOSED;
  right.hand.updateWorldMatrix(true, false);
}

export const fistOf = ({ arms: [{ hand }] }: BearerBody, into: THREE.Vector3): THREE.Vector3 => hand.localToWorld(into.copy(IN_THE_FIST));

export const turnInFist = ({ arms: [{ hand }] }: BearerBody, resting: THREE.Vector3, wanted: THREE.Vector3, share: number, into: THREE.Vector3): THREE.Vector3 =>
  into.copy(resting).transformDirection(hand.matrixWorld).lerp(wanted, share).normalize();
