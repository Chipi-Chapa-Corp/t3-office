import type { CatDoing } from "@t3-office/protocol";
import type { Fur } from "../people/petting.ts";
import { type Vec, mix } from "../world/sculptor.ts";
import { JOINTS, SOLE } from "./anatomy.ts";
import { PARTS, type Pose } from "./rig.ts";

interface Foot {
  readonly at: readonly [x: number, y: number, z: number];
  readonly lean?: number;
  readonly turn?: number;
  readonly out?: number;
  readonly up?: number;
  readonly tuck?: number;
  readonly droop?: number;
  readonly roll?: number;
}

const foot = ({ at, lean = 0, turn = 0, out = 0.15, up = 0.25, tuck = 0, droop = 0, roll = 0 }: Foot): readonly number[] => [...at, lean, turn, out, up, tuck, droop, roll];
const flip = ({ at: [x, y, z], turn = 0, roll = 0, ...rest }: Foot): Foot => ({ ...rest, at: [-x, y, z], turn: -turn, roll: -roll });
const feet = (leftFore: Foot, rightFore: Foot, leftHind: Foot, rightHind: Foot) => ({ leftFore: foot(leftFore), rightFore: foot(rightFore), leftHind: foot(leftHind), rightHind: foot(rightHind) });
const both = (fore: Foot, hind: Foot) => feet(fore, flip(fore), hind, flip(hind));
const tail = (...turns: readonly (readonly [climb: number, heading: number])[]) =>
  Object.fromEntries(turns.map((turn, i) => [`tail${i + 1}`, turn])) as unknown as Pick<Pose, "tail1" | "tail2" | "tail3" | "tail4" | "tail5">;

const STAND: Pose = {
  at: JOINTS.pelvis,
  pelvis: [0, 0, 0],
  loin: [0, 0, 0],
  chest: [0, 0, 0],
  neck: [0, 0, 0],
  head: [0.02, 0, 0],
  ...both({ at: [SOLE.fore[0], 0.002, SOLE.fore[2]] }, { at: [SOLE.hind[0], 0.002, SOLE.hind[2]] }),
  ...tail([0.5, 0], [0.85, 0.05], [1.1, 0.1], [1.2, 0.15], [0.8, 0.3]),
  leftEar: [0, 0, 0],
  rightEar: [0, 0, 0],
  face: [0.04, 0, 0.78],
  girth: [1, 1, 1],
  bun: [0.01],
};

export const RESTS = {
  stand: STAND,
  sit: {
    ...STAND,
    at: [0, 0.097, -0.1],
    pelvis: [-0.88, 0, 0],
    loin: [0.24, 0, 0],
    chest: [0.06, 0, 0],
    neck: [0.4, 0, 0],
    head: [0.18, 0, 0],
    ...both({ at: [0.03, 0.002, 0.062], turn: 0.06, out: 0.1 }, { at: [0.064, 0.001, 0], lean: -1.16, turn: 0.25, out: 0.55 }),
    ...tail([-0.45, 0.35], [-0.05, 1], [0, 1.75], [0, 2.35], [0.05, 2.7]),
  },
  loaf: {
    ...STAND,
    at: [0, 0.112, -0.045],
    pelvis: [0, 0, 0],
    loin: [-0.1, 0, 0],
    chest: [0.05, 0, 0],
    neck: [-0.6, 0, 0],
    head: [0.68, 0, 0],
    ...both({ at: [0.02, 0.04, -0.01], tuck: 0.85 }, { at: [0.03, 0.05, -0.02], tuck: 0.8 }),
    ...tail([-1.35, 1.2], [-0.85, 1.3], [0, 1.95], [0, 3], [0.02, 3.35]),
    face: [0.8, 0, 0.78],
    girth: [0.82, 0.88, 0.46],
    bun: [1],
  },
  curl: {
    ...STAND,
    at: [-0.1, 0.078, -0.01],
    pelvis: [0, -0.35, 1.563],
    loin: [0.75, 0.067, 0],
    chest: [0.85, 0.097, 0],
    neck: [0.9, 0.11, 0],
    head: [0.75, 0.032, -0.5],
    ...feet(
      { at: [0.03, 0.03, 0.03], lean: 0.4, turn: 1.8, tuck: 0.2 },
      { at: [0.02, 0.045, 0.03], lean: 0.4, turn: 1.8, tuck: 0.45, out: -0.48 },
      { at: [0.02, 0.02, -0.02], turn: 1.2 },
      { at: [0.02, 0.045, -0.03], turn: 1.2, out: -0.3 },
    ),
    ...tail([-0.56, 1.1], [-0.3, 1.7], [0, 2.3], [0, 2.85], [0, 3.4]),
    face: [1, 0, 0.2],
  },
  sprawl: {
    ...STAND,
    at: [-0.08, 0.0785, -0.1],
    pelvis: [0, -0.05, 1.563],
    loin: [0.17, 0.01, 0],
    chest: [0.2, 0.01, 0],
    neck: [0.18, 0.01, 0],
    head: [0.15, -0.02, -0.4],
    ...feet(
      { at: [0.15, 0.051, 0.2], lean: 2.1, turn: -0.3, out: -0.2, up: 0.1, roll: 1.75 },
      { at: [0.175, 0.025, 0.175], lean: 1.7, out: 0, up: 0.1, roll: 1.5 },
      { at: [0.14, 0.036, -0.28], lean: 0.9, turn: 0.1, out: -0.2, up: 0.2, droop: 1.4, roll: 1.75 },
      { at: [0.18, 0.024, -0.2], lean: 0.5, turn: -0.1, out: -0.35, up: 0.2, droop: 1.2, roll: 1.5 },
    ),
    ...tail([-0.54, 0.25], [-0.33, 0.55], [0, 0.85], [0, 1], [0.1, 0.75]),
    face: [1, 0, 0.2],
    girth: [0.95, 1.06, 1],
  },
  leap: {
    ...STAND,
    at: [0, 0.262, -0.12],
    pelvis: [-0.3, 0, 0],
    loin: [0.12, 0, 0],
    chest: [0.1, 0, 0],
    neck: [0, 0, 0],
    head: [0.1, 0, 0],
    ...both({ at: [0.034, 0.09, 0.24], lean: 0.5 }, { at: [0.045, 0.05, -0.3], lean: 0.9 }),
    ...tail([0.1, 0], [0.2, 0], [0.3, 0.05], [0.3, 0.1], [0.2, 0.1]),
    leftEar: [-0.2, 0, 0],
    rightEar: [-0.2, 0, 0],
  },
} as const satisfies Readonly<Record<string, Pose>>;

const HELD: Pose = {
  ...STAND,
  at: [0.005, 0.075, -0.1],
  pelvis: [-0.3, 0.15, -0.3],
  loin: [-0.12, 0.08, 0],
  chest: [-0.05, 0.08, 0.05],
  neck: [0.05, -0.5, 0],
  head: [0.4, -1, -0.3],
  ...feet(
    { at: [-0.088, -0.102, 0.156], lean: 1.25, turn: -0.3, out: 0 },
    { at: [-0.098, -0.115, 0.108], lean: 1.25, turn: -0.3, out: 0 },
    { at: [0, -0.005, -0.03], lean: -0.9 },
    { at: [-0.09, -0.185, -0.16], lean: 0.5, droop: 1.1 },
  ),
  ...tail([-0.9, 0], [-1.35, 0], [-1.3, 0.1], [-1, 0.2], [-0.3, 0.3]),
  face: [0.35, 0, 0.78],
};

export const POSES = {
  ...RESTS,
  held: HELD,
  slumped: {
    ...HELD,
    at: [0.005, 0.07, -0.1],
    pelvis: [-0.22, 0.15, -0.36],
    loin: [-0.2, 0.1, 0],
    neck: [0.42, -0.45, -0.1],
    head: [0.5, -0.75, -0.55],
    ...feet(
      { at: [-0.088, -0.112, 0.15], lean: 1.45, turn: -0.3, out: 0 },
      { at: [-0.098, -0.122, 0.1], lean: 1.45, turn: -0.3, out: 0 },
      { at: [0, -0.005, -0.03], lean: -0.9 },
      { at: [-0.09, -0.2, -0.15], lean: 0.35, droop: 1.3 },
    ),
    ...tail([-1, 0], [-1.5, 0], [-1.55, 0], [-1.5, 0.05], [-1.3, 0.1]),
    face: [1, 0, 0.2],
  },
} as const satisfies Readonly<Record<string, Pose>>;

const LOAFING: Omit<Fur, "place"> = { back: [[0, 0.198, 0.015], [0, 0.185, -0.05], [0, 0.162, -0.12]], crown: [[0, 0.262, 0.135], [0, 0.266, 0.1], [0, 0.26, 0.062]] };

export const STROKES: Readonly<Record<CatDoing, Omit<Fur, "place">>> = {
  stand: { back: [[0, 0.312, 0.08], [0, 0.314, -0.03], [0, 0.305, -0.17]], crown: [[0, 0.403, 0.22], [0, 0.402, 0.18], [0, 0.398, 0.16]] },
  sit: { back: [[0, 0.285, 0.04], [0, 0.24, -0.03], [0, 0.18, -0.105]], crown: [[0, 0.402, 0.19], [0, 0.404, 0.15], [0, 0.399, 0.124]] },
  loaf: LOAFING,
  held: LOAFING,
  curl: { back: [[-0.12, 0.151, 0.12], [-0.135, 0.15, 0.045], [-0.09, 0.154, -0.03]], crown: [[0.05, 0.163, 0.16], [0.05, 0.173, 0.135], [0.05, 0.169, 0.102]] },
  sprawl: { back: [[-0.055, 0.149, 0.045], [-0.07, 0.145, -0.02], [-0.06, 0.15, -0.1]], crown: [[-0.07, 0.169, 0.265], [-0.055, 0.166, 0.245], [-0.045, 0.162, 0.23]] },
};

export function blendPoses(from: Pose, to: Pose, share: number): Pose {
  return Object.fromEntries(PARTS.map((part) => [part, from[part].map((value, i) => mix(value, to[part][i]!, share))])) as unknown as Pose;
}
