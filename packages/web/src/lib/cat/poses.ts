import { JOINTS, SOLE } from "./anatomy.ts";
import type { Pose } from "./rig.ts";

type Foot = readonly [x: number, y: number, z: number, lean?: number, turn?: number, out?: number, curl?: number];

const foot = ([x, y, z, lean = 0, turn = 0, out = 0.15, curl = 0]: Foot): readonly number[] => [x, y, z, lean, turn, out, curl];
const flip = ([x, y, z, lean = 0, turn = 0, out = 0.15, curl = 0]: Foot): Foot => [-x, y, z, lean, -turn, out, curl];
const feet = (leftFore: Foot, rightFore: Foot, leftHind: Foot, rightHind: Foot) => ({ leftFore: foot(leftFore), rightFore: foot(rightFore), leftHind: foot(leftHind), rightHind: foot(rightHind) });
const both = (fore: Foot, hind: Foot) => feet(fore, flip(fore), hind, flip(hind));
const tail = (...turns: readonly (readonly [pitch: number, yaw: number])[]) =>
  Object.fromEntries(turns.map((turn, i) => [`tail${i + 1}`, turn])) as unknown as Pick<Pose, "tail1" | "tail2" | "tail3" | "tail4" | "tail5">;

const STAND: Pose = {
  at: JOINTS.pelvis,
  pelvis: [0, 0, 0],
  loin: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [-0.05, 0, 0],
  head: [0.05, 0, 0],
  ...both([SOLE.fore[0], 0, SOLE.fore[2]], [SOLE.hind[0], 0, SOLE.hind[2]]),
  ...tail([0.55, 0], [0.45, 0.06], [0.3, 0.05], [0.0, 0.05], [-0.7, 0.1]),
  leftEar: [0, 0, 0],
  rightEar: [0, 0, 0],
  face: [0, 0, 0.5],
  breath: [0],
};

export const POSES = {
  stand: STAND,
  sit: {
    ...STAND,
    at: [0, 0.098, -0.1],
    pelvis: [-0.88, 0, 0],
    loin: [0.24, 0, 0],
    chest: [0.06, 0, 0],
    neck: [0.14, 0, 0],
    head: [0.44, 0, 0],
    ...both([0.03, 0, 0.062, 0, 0.06, 0.1], [0.066, 0, 0.0, -1.16, 0.25, 0.55]),
    ...tail([0.72, 0.42], [0.1, 0.62], [0.0, 0.72], [0.0, 0.7], [0.0, 0.5]),
  },
  loaf: {
    ...STAND,
    at: [0, 0.1, -0.1],
    pelvis: [-0.08, 0, 0],
    loin: [0.16, 0, 0],
    chest: [0.14, 0, 0],
    neck: [-0.42, 0, 0],
    head: [0.2, 0, 0],
    ...both([0.026, 0.03, 0.115, 1.45, -0.5, 0.2], [0.056, 0, -0.06, -1.16, 0.12, 0.6]),
    ...tail([-0.5, 0.75], [0.35, 0.75], [0.1, 0.75], [0, 0.6], [0, 0.4]),
    face: [0.62, 0, 0.2],
  },
  curl: {
    ...STAND,
    at: [-0.1, 0.072, -0.01],
    pelvis: [0, -0.35, 1.52],
    loin: [0.75, 0.08, 0],
    chest: [0.85, 0.1, 0],
    neck: [0.9, 0.12, 0],
    head: [0.75, 0.05, -0.5],
    ...feet([0.03, 0.03, 0.03, 0.4, 1.8], [0.02, 0.055, 0.03, 0.4, 1.8], [0.02, 0.02, -0.02, 0, 1.2], [0.02, 0.045, -0.03, 0, 1.2, -0.3]),
    ...tail([-0.5, -0.12], [-0.65, -0.05], [-0.65, 0], [-0.6, 0], [-0.5, 0]),
    face: [1, 0, 0.2],
  },
} as const satisfies Readonly<Record<string, Pose>>;
