import { JOINTS, SOLE } from "./anatomy.ts";
import type { Pose } from "./rig.ts";

interface Foot {
  readonly at: readonly [x: number, y: number, z: number];
  readonly lean?: number;
  readonly turn?: number;
  readonly out?: number;
  readonly up?: number;
  readonly tuck?: number;
}

const foot = ({ at, lean = 0, turn = 0, out = 0.15, up = 0.25, tuck = 0 }: Foot): readonly number[] => [...at, lean, turn, out, up, tuck];
const flip = ({ at: [x, y, z], turn = 0, ...rest }: Foot): Foot => ({ ...rest, at: [-x, y, z], turn: -turn });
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
  face: [0.04, 0, 0.5],
  girth: [1, 1, 1],
  belly: [1, 1, 1],
  bib: [1, 1, 1],
};

export const POSES = {
  stand: STAND,
  sit: {
    ...STAND,
    at: [0, 0.097, -0.1],
    pelvis: [-0.88, 0, 0],
    loin: [0.24, 0, 0],
    chest: [0.06, 0, 0],
    neck: [0.14, 0, 0],
    head: [0.44, 0, 0],
    ...both({ at: [0.03, 0.002, 0.062], turn: 0.06, out: 0.1 }, { at: [0.064, 0.001, 0], lean: -1.16, turn: 0.25, out: 0.55 }),
    ...tail([-0.45, 0.35], [-0.05, 1], [0, 1.75], [0, 2.35], [0.05, 2.7]),
  },
  loaf: {
    ...STAND,
    at: [0, 0.096, -0.065],
    pelvis: [-0.092, 0, 0],
    loin: [0.14, 0, 0],
    chest: [0.12, 0, 0],
    neck: [0.3, 0, 0],
    head: [-0.36, 0, 0],
    ...both({ at: [0.012, 0.045, -0.03], lean: 1.4, out: -0.5, up: 0.2, tuck: 0.5 }, { at: [0.036, 0.004, -0.013], lean: -1.21, out: 0.14, up: 0.36, tuck: 0.19 }),
    ...tail([-1.05, 0.5], [-0.54, 1.35], [0, 2.2], [0, 2.95], [0.04, 3.3]),
    face: [0.8, 0, 0.35],
    girth: [1.22, 1.06, 0.74],
    belly: [1.4, 0.57, 0.82],
    bib: [1.6, 0.495, 1.02],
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
    ...tail([-0.56, 0.7], [-0.3, 1.2], [0, 1.8], [0, 2.4], [0, 2.9]),
    face: [1, 0, 0.2],
  },
} as const satisfies Readonly<Record<string, Pose>>;
