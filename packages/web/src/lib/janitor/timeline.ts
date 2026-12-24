import * as THREE from "three";
import { KNEE_DROP } from "../people/anatomy.ts";
import { BLANKET } from "./blanket.ts";

type Track = readonly (readonly [key: number, value: number])[];

const { lerp, smootherstep } = THREE.MathUtils;

export const SHOES_OFF = 1.4;
export const FEET_LEAVE = 2.2;
export const ASLEEP = 7.8;
export const IN_BED = 8.2;

export const MATTRESS = 0.585;
const TUCKED = 0.31;
const FEET = { ahead: 0.3396, below: 0.345 } as const;

export const YAW: Track = [[2.65, 0], [3.3, Math.PI / 2]];
export const ACROSS: Track = [[2.65, 0], [3.35, 1]];
export const SEAT_AT_LEAN: Track = [[-1.475, 0.75], [-1.35, 0.733], [-1.2, 0.706], [-0.8, 0.631], [-0.4, 0.575], [0, 0.559], [0.5, 0.566], [1, 0.603], [1.12, 0.61]];
export const BACK: Track = [[0, 0], [1.2, 1.25], [1.5, 1.25], [2.3, 0], [2.66, 0], [3, -0.4], [3.3, -0.3], [3.5, -0.3], [4.05, -0.15], [4.2, -0.15], [4.8, 1.12], [4.95, 1.12], [6.3, -1.35], [6.85, -1.35], [7.5, -1.475]];
export const THIGH: Track = [[2.2, -0.93], [2.5, -1.5], [2.75, -2.1], [3.05, -1.98], [3.45, -1.34]];
const SHIN: Track = [[2.5, 0.129], [2.8, -0.8], [3.05, -1.25], [3.45, -1.53]];
export const LEGS_DOWN: Track = [[3.05, 0], [3.45, 1]];
export const ARM: Track = [[0, -0.22], [1.1, -0.9], [1.6, -0.9], [2.4, 0.6], [3.3, 0.62], [4.7, -0.9], [6.3, 0.05]];
export const ELBOW: Track = [[0, -0.68], [1.1, -0.1], [2.4, -0.1], [3.3, -0.35], [6.3, -0.3]];
export const NOD: Track = [[0, 0], [1.2, 0.2], [2.3, 0], [3.4, 0], [4, 0.24], [4.8, 0.05], [6.1, 0.3], [6.8, 0.35], [7.4, -0.02]];
export const HEM_X: Track = [[4.95, 0.66], [6.3, BLANKET.hem]];
export const HEM_RISE: Track = [[4.95, 0.045], [5.4, 0.42], [5.85, 0.48], [6.3, TUCKED]];
export const HOLDS_SHOES: Track = [[0.5, 0], [1.2, 1], [1.5, 1], [2.1, 0]];
export const HOLDS_HEM: Track = [[4.25, 0], [4.9, 1]];
export const HOLDS_CAP: Track = [[6.25, 0], [6.65, 1], [7.4, 1], [7.85, 0]];
export const CAP_OFF: Track = [[6.65, 0], [7.4, 1]];
export const NUDGED: Track = [[2.95, 0], [3.2, 1]];

export function at(track: Track, key: number): number {
  const next = track.findIndex(([when]) => when >= key);
  if (next === 0) return track[0]![1];
  if (next < 0) return track.at(-1)![1];
  const [[a, from], [b, to]] = [track[next - 1]!, track[next]!];
  return lerp(from, to, smootherstep(key, a, b));
}

export function shinAt(key: number): number {
  if (key >= SHIN[0]![0]) return at(SHIN, key);
  return Math.asin((KNEE_DROP * Math.sin(-at(THIGH, key)) - FEET.ahead) / FEET.below);
}
