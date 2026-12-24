import type { Perch } from "./perches.ts";
import type { Vec } from "./sculptor.ts";

export interface Posture {
  readonly verb: string;
  readonly feet: "floor" | "tucked" | "free";
  readonly back: number;
  readonly thigh: number;
  readonly shin: number;
  readonly toes: number;
  readonly arm: number;
  readonly elbow: number;
}

export interface SeatPose extends Perch {
  readonly posture: Posture;
  readonly step: number;
}

export const UPRIGHT: Posture = { verb: "Sit down", feet: "floor", back: 0, thigh: -1.44, shin: 0, toes: 0, arm: -0.22, elbow: -0.68 };
export const AT_TABLE: Posture = { ...UPRIGHT, feet: "tucked", arm: -0.3, elbow: -1 };
const RECLINED: Posture = { verb: "Lean back", feet: "free", back: -0.56, thigh: -1.72, shin: -0.4, toes: 0, arm: -0.3, elbow: -0.75 };
export const LYING: Posture = { verb: "Lie down", feet: "free", back: -1.3, thigh: -1.8, shin: -1.85, toes: 0, arm: -2.75, elbow: -2.1 };
export const GROUNDED: Posture = { verb: "Sit down", feet: "free", back: -0.24, thigh: -2.15, shin: -0.6, toes: 0, arm: 0.62, elbow: 0 };
export const AT_LOW_TABLE: Posture = { verb: "Kneel down", feet: "free", back: 0, thigh: -0.965, shin: 1.545, toes: 1.4, arm: -0.35, elbow: -0.85 };
const SWINGING: Posture = { ...UPRIGHT, verb: "Swing", feet: "free", arm: 1, elbow: -2.4 };
const AT_CABINET: Posture = { ...UPRIGHT, verb: "Play" };
const AT_CLAW: Posture = { ...UPRIGHT, verb: "Win a toy" };
const IN_THE_CHAIR: Posture = { ...UPRIGHT, verb: "New haircut", feet: "free", thigh: -1.3, shin: -0.3 };
const ON_THE_PAD: Posture = { ...UPRIGHT, verb: "Dance" };
export const SWING_ROPE = 0.265;
export const STOOL_RING = 0.22;

export const pose = (at: Vec, rotY = 0, posture = UPRIGHT, step = 0): SeatPose => ({ at, rotY, posture, step });
const row = (sides: readonly number[], height: number, ahead: number, rotY = 0, posture = UPRIGHT, step = 0) => sides.map((side) => pose([side, height, ahead], rotY, posture, step));
const faceToFace = (apart: number, height: number, turn = 0) => [-1, 1].map((side) => pose([side * apart, height, 0], side * (turn - Math.PI / 2), AT_TABLE));
const arc = (radius: number, height: number, step: number) => [0.8, 1.19, Math.PI / 2, 1.95, 2.34].map((angle) => pose([Math.cos(angle) * radius, height, -Math.sin(angle) * radius], Math.atan2(-Math.cos(angle), Math.sin(angle)), UPRIGHT, step));

export const SEAT_POSES = {
  bench_seat: row([0], 0.475, 0.04),
  bench: row([-0.42, 0.42], 0.475, 0.04),
  bus_stop: row([-0.05, 0.95], 0.545, -0.2, 0, UPRIGHT, 0.05),
  picnic_table: [...row([-0.38, 0.38], 0.48, 0.68, Math.PI, AT_TABLE), ...row([-0.38, 0.38], 0.48, -0.68, 0, AT_TABLE)],
  bleacher: [0.425, 0.805, 1.185].flatMap((height, tier, tiers) => row([-1.7, -0.6, 0.6, 1.7], height, 0.12 - tier * 0.625, 0, UPRIGHT, tiers[tier - 1])),
  sitting_steps: [...arc(1.68, 0.38, 0), ...arc(2.36, 0.76, 0.38)],
  log_seat: row([-0.4, 0.4], 0.43, 0),
  swing: [pose([0, 0.605, -0.04], 0, SWINGING)],
  picnic_blanket: [pose([-0.62, 0.13, 0.55], 0.5, GROUNDED), pose([0.74, 0.13, -0.5], -1.4, GROUNDED)],
  deck_chair: [pose([0, 0.46, 0.07], 0, RECLINED)],
  hammock: [pose([0.3, 0.64, 0], Math.PI / 2, LYING)],
  cafe_set: faceToFace(0.7, 0.48, 0.18),
  cafe_table: faceToFace(0.52, 0.473),
  pizza_table: faceToFace(0.54, 0.473),
  cinema_seats: row([-0.825, -0.275, 0.275, 0.825], 0.465, 0.05),
  ramen_bar: row([-0.48, 0, 0.48], 0.69, 0.34, Math.PI, AT_TABLE, STOOL_RING),
  guitar_corner: row([0.4], 0.69, 0.3, 0, UPRIGHT, STOOL_RING),
  sofa_set: row([-0.3, 0.3], 0.48, 0.06),
  cellar_sofa: [pose([-0.32, 0.495, 0.05]), pose([0.46, 0.505, 0.08])],
  armchair: row([0], 0.51, 0.06),
  barber_chair: [pose([0, 0.6, 0.07], 0, IN_THE_CHAIR, 0.24)],
  claw_machine: [pose([0, 0, 0.68], Math.PI, AT_CLAW)],
  moon_cat_cabinet: [pose([0, 0, 0.66], Math.PI, AT_CABINET)],
  dance_machine: [pose([0, 0.043, 0.3], Math.PI, ON_THE_PAD, 0.043)],
} satisfies Readonly<Record<string, readonly SeatPose[]>>;
