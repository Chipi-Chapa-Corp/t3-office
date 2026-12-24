import type * as THREE from "three";
import { POSES, blendPoses } from "./poses.ts";
import type { PARTS, Pose } from "./rig.ts";

export interface Arms {
  readonly place: THREE.Matrix4;
  readonly lifted: number;
  readonly asleep: number;
  readonly restless: number;
}

const TIP = { every: 2.3, swings: 0.45 } as const;
const KICKS = 8.5;

function moved(pose: Pose, by: Partial<Record<(typeof PARTS)[number], readonly number[]>>): Pose {
  return { ...pose, ...Object.fromEntries(Object.entries(by).map(([part, change]) => [part, pose[part as keyof Pose].map((value, i) => value + (change[i] ?? 0))])) };
}

export function poseInArms(lying: Pose, { lifted, asleep, restless }: Pick<Arms, "lifted" | "asleep" | "restless">, seconds: number): Pose {
  const kick = (phase: number) => Math.sin(seconds * KICKS + phase) * restless;
  const tip = Math.sin((seconds / TIP.every) * Math.PI * 2) * TIP.swings * (1 - asleep);
  const held = moved(blendPoses(POSES.held, POSES.slumped, asleep), {
    chest: [0, 0.09 * kick(0), 0.08 * kick(1)],
    head: [-0.25 * restless, 0.3 * kick(0.6), 0],
    leftFore: [0, 0.03 * (restless + kick(0)), 0.02 * kick(1.6), -0.5 * restless],
    rightFore: [0, 0.03 * (restless + kick(2.4)), 0.02 * kick(4), -0.5 * restless],
    rightHind: [0, 0.035 * (restless + kick(1.2)), 0.045 * kick(2.8)],
    leftEar: [-0.4 * restless, 0.5 * restless],
    rightEar: [-0.4 * restless, -0.5 * restless],
    face: [-0.35 * restless],
    tail3: [0, 0.35 * kick(2)],
    tail4: [0, tip * 0.5 + 0.5 * kick(1.4)],
    tail5: [0, tip + 0.6 * kick(0.8)],
  });
  return blendPoses(lying, held, lifted);
}
