import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { Skeleton } from "../people/skeleton.ts";
import { HIP } from "../sitting3d.ts";
import { type BearerBody, foldFingers, graspWithArm, makeRoom } from "../things/bearerBody.ts";
import { ROUND_THE_BAR } from "../things/cyclist3d.ts";
import type { Motor } from "./motor.ts";
import type { Helm } from "./models.ts";

const HANDS_FOLLOW = 0.95;
const LAID_OVER = 0.6;
const LEVEL_HEAD = 0.85;
const LOOKS_INTO_BEND = 0.5;
const RIM = 0.014;
const EYE = { neck: 0.6, up: 0.24, ahead: 0.06 } as const;
const SHOULDERS_TURN = 0.8;
const SIDES = [-1, 1] as const;
const WAIST = { up: 0.99, across: 0.115, ahead: 0.075 } as const;
const HELD_LOOSELY = 0.35;
const LEANS_ON = 0.2;

const reclined = new THREE.Quaternion();
const facing = new THREE.Quaternion();
const hips = new THREE.Vector3();
const lift = new THREE.Vector3();
const [target, palm, fingers] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const wheel = new THREE.Matrix4();
const undo = new THREE.Matrix4();
const waist = new THREE.Matrix4();
const size = new THREE.Vector3();
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export function placeHelm(body: THREE.Matrix4, { ahead, side, up, tilt }: Helm, into: THREE.Matrix4): THREE.Matrix4 {
  return into.makeRotationX(tilt).setPosition(side, up, ahead).premultiply(body);
}

function placeTorso({ body, steer, model: { places, helm } }: Motor, scale: number, into: THREE.Matrix4): THREE.Matrix4 {
  const { side, hip, ahead, posture } = places[0]!;
  facing.setFromRotationMatrix(body).multiply(reclined.setFromAxisAngle(RIGHT, posture.back)).multiply(reclined.setFromAxisAngle(UP, helm.grip === "bar" ? steer * SHOULDERS_TURN : 0));
  return into.compose(hips.set(side, hip, ahead).applyMatrix4(body), facing, size.setScalar(scale)).multiply(undo.makeTranslation(0, -HIP, 0));
}

function holdOnTo(driver: BearerBody, motor: Motor, spine: THREE.Object3D, bearer: BearerBody): void {
  placeTorso(motor, driver.scale, waist);
  bearer.gait.root.updateWorldMatrix(true, true);
  undo.copy(spine.matrixWorld).invert();
  SIDES.forEach((hand, i) => {
    const arm = bearer.arms[i]!;
    const [across, along] = [hand * WAIST.across, WAIST.ahead];
    makeRoom(driver.girth, target.set(across, WAIST.up, along)).applyMatrix4(waist).applyMatrix4(undo).sub(arm.shoulder.position);
    palm.set(-across, 0, -along);
    fingers.set(-along * hand, 0, across * hand);
    for (const direction of [palm, fingers]) direction.transformDirection(waist).transformDirection(undo);
    graspWithArm(arm, hand, { at: target, palm, fingers });
    foldFingers(arm, hand, HELD_LOOSELY);
  });
}

export function sitAboard(motor: Motor, index: number, { body: pivot, spine, neck, head }: Skeleton, bearer: BearerBody, driver: BearerBody | null): void {
  const { body, steer, model: { places, helm } } = motor;
  const { side, hip, ahead, posture } = places[index]!;
  const { scale, gait: { root } } = bearer;
  const back = posture.back + (driver ? LEANS_ON : 0);
  facing.setFromRotationMatrix(body);
  pivot.quaternion.copy(facing).multiply(reclined.setFromAxisAngle(RIGHT, back));
  hips.set(side, hip, ahead).applyMatrix4(body).sub(root.position).divideScalar(scale);
  pivot.position.copy(hips).sub(lift.set(0, HIP, 0).applyQuaternion(pivot.quaternion));
  const turned = index === 0 ? steer : 0;
  const shoulders = helm.grip === "bar" ? turned * SHOULDERS_TURN : 0;
  turnAbout(spine, HIP, 0, shoulders, 0);
  turnAbout(neck, head.position.y, -back * LEVEL_HEAD, turned * LOOKS_INTO_BEND - shoulders, 0);
  if (driver) holdOnTo(driver, motor, spine, bearer);
  if (index !== 0) return;
  placeHelm(body, helm, wheel);
  root.updateWorldMatrix(true, true);
  undo.copy(spine.matrixWorld).invert();
  const round = THREE.MathUtils.clamp(steer * helm.perSteer, -HANDS_FOLLOW, HANDS_FOLLOW);
  SIDES.forEach((hand, i) => {
    const angle = -hand * helm.hands - round;
    const [across, along] = [-Math.sin(angle), Math.cos(angle)];
    if (helm.grip === "rim") {
      target.set(across * (helm.radius + RIM), 0, along * (helm.radius + RIM));
      palm.set(-across, -LAID_OVER, -along);
      fingers.set(0, -1, 0);
    } else {
      target.set(across * helm.radius, RIM, along * helm.radius);
      palm.set(0, -1, 0);
      fingers.set(along * -hand, 0, across * hand);
    }
    const arm = bearer.arms[i]!;
    target.applyMatrix4(wheel).applyMatrix4(undo).sub(arm.shoulder.position);
    for (const direction of [palm, fingers]) direction.transformDirection(wheel).transformDirection(undo);
    graspWithArm(arm, hand, { at: target, palm, fingers });
    foldFingers(arm, hand, ROUND_THE_BAR);
  });
}

export function eyeAboard({ body, model: { places } }: Motor, index: number, into: THREE.Vector3): THREE.Vector3 {
  const { side, hip, ahead, posture: { back } } = places[index]!;
  return into.set(side, hip + EYE.neck * Math.cos(back) + EYE.up, ahead + EYE.neck * Math.sin(back) + EYE.ahead).applyMatrix4(body);
}
