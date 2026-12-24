import type { Vec } from "../world/sculptor.ts";

export interface Anatomy {
  readonly joints: Readonly<Record<CatBone, Vec>>;
  readonly sole: Readonly<Record<"fore" | "hind", Vec>>;
}

export const CAT_BONES = [
  "pelvis", "loin", "chest", "neck", "head", "jaw", "lids", "eyes", "leftPupil", "rightPupil", "leftEar", "rightEar",
  "leftArm", "leftForearm", "leftPaw", "rightArm", "rightForearm", "rightPaw",
  "leftThigh", "leftShin", "leftHock", "leftToes", "rightThigh", "rightShin", "rightHock", "rightToes",
  "tail1", "tail2", "tail3", "tail4", "tail5", "bun",
] as const;
export type CatBone = (typeof CAT_BONES)[number];

export const FLANKS = ["left", "right"] as const;
export type Flank = (typeof FLANKS)[number];
export const TAIL = ["tail1", "tail2", "tail3", "tail4", "tail5"] as const;

const mirrored = ([x, y, z]: Vec, flank: Flank): Vec => [flank === "left" ? x : -x, y, z];

const NECK_TOP: Vec = [0, 0.302, 0.168];
export const HEAD_SIZE = 1.1;

export function onHead([x, y, z]: Vec): Vec {
  return [x * HEAD_SIZE, NECK_TOP[1] + y * HEAD_SIZE, NECK_TOP[2] + z * HEAD_SIZE];
}

const EYE_SPOT: Vec = [0.0272, 0.0325, 0.0714];

const PAIRED = {
  Pupil: onHead(EYE_SPOT),
  Ear: onHead([0.042, 0.062, 0.03]),
  Arm: [0.042, 0.215, 0.125],
  Forearm: [0.046, 0.135, 0.085],
  Paw: [0.044, 0.042, 0.102],
  Thigh: [0.038, 0.232, -0.15],
  Shin: [0.052, 0.137, -0.103],
  Hock: [0.048, 0.072, -0.185],
  Toes: [0.048, 0.016, -0.168],
} as const satisfies Readonly<Record<string, Vec>>;
type Paired = keyof typeof PAIRED;

export const TAIL_LINK = 0.062;

export const JOINTS = {
  bun: [0, 0, 0],
  pelvis: [0, 0.262, -0.135],
  loin: [0, 0.272, -0.055],
  chest: [0, 0.268, 0.035],
  neck: [0, 0.262, 0.118],
  head: NECK_TOP,
  jaw: onHead([0, 0.007, 0.045]),
  lids: onHead([0, EYE_SPOT[1], EYE_SPOT[2]]),
  eyes: onHead([0, EYE_SPOT[1], EYE_SPOT[2]]),
  ...(Object.fromEntries(FLANKS.flatMap((flank) => Object.entries(PAIRED).map(([part, at]) => [`${flank}${part}`, mirrored(at, flank)]))) as Record<`${Flank}${Paired}`, Vec>),
  ...(Object.fromEntries(TAIL.map((bone, i) => [bone, [0, 0.283, -0.2 - i * TAIL_LINK]])) as unknown as Record<(typeof TAIL)[number], Vec>),
} as const satisfies Readonly<Record<CatBone, Vec>>;

export const EYE_RADIUS = 0.0195;
export const SOLE = { fore: [0.044, 0, 0.12], hind: [0.048, 0, -0.156] } as const satisfies Readonly<Record<string, Vec>>;
