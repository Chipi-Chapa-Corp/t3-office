import * as THREE from "three";
import { type GaitBody, type Leg, measureLeg } from "../gait3d.ts";

const STRETCHED = 0.995;

export interface Arm {
  readonly shoulder: THREE.Object3D;
  readonly elbow: THREE.Object3D;
  readonly hand: THREE.Object3D;
}

export interface BearerBody {
  readonly gait: GaitBody;
  readonly legs: readonly [Leg, Leg];
  readonly arms: readonly [right: Arm, left: Arm];
  readonly scale: number;
}

const measured = new THREE.Vector3();
const bent = new THREE.Vector3();
const swivel = new THREE.Quaternion();

export function findBearerBody(gait: GaitBody): BearerBody {
  const joint = (name: string) => gait.root.getObjectByName(name)!;
  const arm = (side: string): Arm => ({ shoulder: joint(`${side}ArmPivot`), elbow: joint(`${side}ElbowPivot`), hand: joint(`${side}HandAttach`) });
  return {
    gait,
    legs: [measureLeg(gait.legs[0]), measureLeg(gait.legs[1])],
    arms: [arm("Left"), arm("Right")],
    scale: gait.bodyPivot.getWorldScale(measured).y,
  };
}

export function showHead({ gait }: BearerBody, isShown: boolean): void {
  gait.head.visible = isShown;
}

export function reachWithArm({ shoulder, elbow, hand }: Arm, spot: THREE.Vector3, outwards: number): void {
  const [upper, fore] = [elbow.position, hand.position];
  const [a, b] = [Math.hypot(upper.y, upper.z), Math.hypot(fore.y, fore.z)];
  const distance = Math.min(spot.length(), (a + b) * STRETCHED);
  const between = Math.acos(THREE.MathUtils.clamp((distance * distance - a * a - b * b) / (2 * a * b), -1, 1));
  const bend = between - Math.atan2(fore.z, -fore.y) + Math.atan2(upper.z, -upper.y);
  elbow.rotation.set(-bend, 0, 0);
  bent.copy(fore).applyEuler(elbow.rotation).add(upper).normalize();
  spot.normalize();
  shoulder.quaternion.setFromUnitVectors(bent, spot).premultiply(swivel.setFromAxisAngle(spot, outwards));
}
