import type { Skin } from "../mesh.ts";
import { CHROME_CODE, LACQUER_CODE, PAINT_CODE, type Vec } from "../sculptor.ts";

export type Curve = readonly (readonly [at: number, value: number])[];

export interface Corner {
  readonly depth: number;
  readonly square: number;
}

export interface Rail {
  readonly at: number;
  readonly side: number;
  readonly front: number;
  readonly rear: number;
}

export interface Hoop {
  readonly front: number;
  readonly rear: number;
  readonly half: number;
  readonly halfRear: number;
  readonly bow: Corner;
  readonly stern: Corner;
}

export interface Opening {
  readonly foot: Hoop;
  readonly top: Hoop;
  readonly cant: Curve;
  readonly windscreen: number;
}

export interface Cabin extends Opening {
  readonly crown: number;
  readonly bulge: number;
  readonly sash: readonly [low: number, high: number];
  readonly backlight: number;
  readonly windows: readonly (readonly [from: number, to: number])[];
  readonly roof: Skin;
  readonly pillars: Skin;
  readonly isLit: boolean;
}

export interface Arch {
  readonly at: number;
  readonly radius: number;
  readonly up: number;
  readonly skirt: number;
}

export interface Doorways {
  readonly at: readonly number[];
  readonly half: number;
}

export interface BodyPlan {
  readonly length: number;
  readonly half: number;
  readonly nose: Corner;
  readonly tail: Corner;
  readonly waist: Curve;
  readonly deck: Curve;
  readonly sill: Curve;
  readonly rails: readonly Rail[];
  readonly crown: number;
  readonly hasFlatDeck?: true;
  readonly arches: readonly Arch[];
  readonly cabin: Opening;
  readonly doorways?: Doorways;
  readonly isCoupled?: boolean;
  readonly skinAt: (rail: number, ahead: number) => Skin;
}

export type End = "nose" | "tail";

export const PAINTED: Skin = { color: 0xffffff, code: PAINT_CODE };
export const CHROME: Skin = { color: 0xe6ebf0, code: CHROME_CODE };
export const RUBBER: Skin = { color: 0x252c40 };
export const DARK: Skin = { color: 0x1c2233 };
export const lacquer = (color: number): Skin => ({ color, code: LACQUER_CODE });
export const CREAM = lacquer(0xf6eedc);

function easedSlope(before: number, after: number): number {
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
}

function slopeTo(curve: Curve, k: number): number {
  const [from, to] = [curve[k - 1]!, curve[k]!];
  return (to[1] - from[1]) / (to[0] - from[0]);
}

export function follow(curve: Curve, x: number): number {
  const last = curve.length - 1;
  if (x <= curve[0]![0]) return curve[0]![1];
  if (x >= curve[last]![0]) return curve[last]![1];
  let k = 1;
  while (curve[k]![0] <= x) k += 1;
  const from = curve[k - 1]!;
  const to = curve[k]!;
  const h = to[0] - from[0];
  const slope = (to[1] - from[1]) / h;
  const start = k === 1 ? slope : easedSlope(slopeTo(curve, k - 1), slope);
  const end = k === last ? slope : easedSlope(slope, slopeTo(curve, k + 1));
  const t = (x - from[0]) / h;
  const u = 1 - t;
  return from[1] * (1 + 2 * t) * u * u + start * h * t * u * u + to[1] * t * t * (3 - 2 * t) - end * h * t * t * u;
}

export const spot = (ahead: number, side: number, up: number): Vec => [side, -ahead, up];

export function mirror([x, y, z]: Vec): Vec {
  return [-x, y, z];
}
