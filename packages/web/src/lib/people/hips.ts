import * as THREE from "three";
import { bendLeg } from "../gait3d.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import { SIDES } from "./anatomy.ts";

export interface Settling {
  readonly drop: number;
  readonly twist: number;
  readonly tucked: number;
}

const TUCKED = { across: 0.12, lower: 0.03, ahead: 0.28, shinsApart: 0.05 } as const;
const KNEES_APART = 0.8;
const FOOT_ON_ITS_SIDE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 0, 0));

const planted = [new THREE.Matrix4(), new THREE.Matrix4()] as const;
const [ankleAt, toAnkle, reached] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [soleTurn, legTurn] = [new THREE.Quaternion(), new THREE.Quaternion()];
const intoBody = new THREE.Matrix4();

export function settleHips({ gait: { bodyPivot }, legs }: BearerBody, { drop, twist, tucked }: Settling): void {
  bodyPivot.updateWorldMatrix(true, false);
  legs.forEach(({ ankle }, i) => {
    ankle.updateWorldMatrix(true, false);
    planted[i]!.copy(ankle.matrixWorld);
  });
  bodyPivot.position.y -= drop;
  bodyPivot.rotation.y += twist;
  bodyPivot.updateWorldMatrix(false, false);
  intoBody.copy(bodyPivot.matrixWorld).invert();
  SIDES.forEach((side, i) => {
    const { hip, knee, ankle } = legs[i]!;
    const foot = planted[i]!.premultiply(intoBody);
    ankleAt.setFromMatrixPosition(foot);
    ankleAt.lerp(toAnkle.set(-side * TUCKED.across, ankleAt.y - TUCKED.lower, TUCKED.ahead + side * TUCKED.shinsApart), tucked).sub(hip.position);
    bendLeg(legs[i]!, ankleAt);
    toAnkle.copy(ankleAt).normalize();
    reached.copy(ankle.position).applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(hip.quaternion).normalize();
    hip.quaternion.premultiply(legTurn.setFromUnitVectors(reached, toAnkle));
    hip.quaternion.premultiply(legTurn.setFromAxisAngle(toAnkle, -side * KNEES_APART * tucked));
    legTurn.multiplyQuaternions(hip.quaternion, knee.quaternion).invert();
    ankle.quaternion.multiplyQuaternions(legTurn, soleTurn.setFromRotationMatrix(foot)).slerp(FOOT_ON_ITS_SIDE, tucked);
  });
}
