import * as THREE from "three";
import type { BearerBody } from "../things/bearerBody.ts";
import { SIDES } from "./anatomy.ts";
import { liftOf, placeAnkle } from "./footing.ts";

export interface Settling {
  readonly drop: number;
  readonly twist: number;
  readonly lean: number;
  readonly tucked: number;
  readonly lifts: readonly [left: number, right: number];
}

const TUCKED = { across: 0.12, lower: 0.03, ahead: 0.28, shinsApart: 0.05 } as const;
const CROSSES = { from: 0.24, apart: 0.26, lasts: 0.42 } as const;
const KNEES_APART = 0.8;
const FOOT_ON_ITS_SIDE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 0, 0));

const planted = [new THREE.Matrix4(), new THREE.Matrix4()] as const;
const [ankleAt, crossed] = [new THREE.Vector3(), new THREE.Vector3()];
const [soleTurn, legTurn] = [new THREE.Quaternion(), new THREE.Quaternion()];
const intoBody = new THREE.Matrix4();

export function settleHips({ gait: { bodyPivot }, legs }: BearerBody, { drop, twist, lean, tucked, lifts }: Settling): void {
  bodyPivot.updateWorldMatrix(true, false);
  legs.forEach(({ ankle }, i) => {
    ankle.updateWorldMatrix(true, false);
    planted[i]!.copy(ankle.matrixWorld);
  });
  const { position, rotation } = bodyPivot;
  const hipHeight = legs[0].hip.position.y;
  const back = hipHeight * Math.sin(lean);
  position.set(position.x - Math.sin(rotation.y) * back, position.y - drop + hipHeight * (1 - Math.cos(lean)), position.z - Math.cos(rotation.y) * back);
  rotation.x += lean;
  rotation.y += twist;
  bodyPivot.updateWorldMatrix(false, false);
  intoBody.copy(bodyPivot.matrixWorld).invert();
  SIDES.forEach((side, i) => {
    const { hip, knee, ankle } = legs[i]!;
    const foot = planted[i]!.premultiply(intoBody);
    const from = CROSSES.from + i * CROSSES.apart;
    const share = THREE.MathUtils.smoothstep(tucked, from, from + CROSSES.lasts);
    ankleAt.setFromMatrixPosition(foot);
    ankleAt.lerp(crossed.set(-side * TUCKED.across, ankleAt.y - TUCKED.lower, TUCKED.ahead + side * TUCKED.shinsApart), share).sub(hip.position);
    ankleAt.y += liftOf(TUCKED.ahead, share) + lifts[i]!;
    const toAnkle = placeAnkle(legs[i]!, ankleAt);
    hip.quaternion.premultiply(legTurn.setFromAxisAngle(toAnkle, -side * KNEES_APART * share));
    legTurn.multiplyQuaternions(hip.quaternion, knee.quaternion).invert();
    ankle.quaternion.multiplyQuaternions(legTurn, soleTurn.setFromRotationMatrix(foot)).slerp(FOOT_ON_ITS_SIDE, share);
  });
}
