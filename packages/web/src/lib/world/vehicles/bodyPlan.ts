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

export interface Cabin {
  readonly foot: Hoop;
  readonly top: Hoop;
  readonly cant: Curve;
  readonly crown: number;
  readonly bulge: number;
  readonly sash: readonly [low: number, high: number];
  readonly windscreen: number;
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
  readonly side: 1 | -1;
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
  readonly arches: readonly Arch[];
  readonly cabin: Cabin;
  readonly doorways?: Doorways;
  readonly skinAt: (rail: number, ahead: number) => Skin;
}

export type End = "nose" | "tail";

export const PAINTED: Skin = { color: 0xffffff, code: PAINT_CODE };
export const CHROME: Skin = { color: 0xe6ebf0, code: CHROME_CODE };
export const RUBBER: Skin = { color: 0x252c40 };
export const DARK: Skin = { color: 0x1c2233 };
export const lacquer = (color: number): Skin => ({ color, code: LACQUER_CODE });
export const CREAM = lacquer(0xf6eedc);

export function follow(curve: Curve, x: number): number {
  const last = curve.length - 1;
  if (x <= curve[0]![0]) return curve[0]![1];
  if (x >= curve[last]![0]) return curve[last]![1];
  const i = curve.findIndex(([at]) => at > x) - 1;
  const slope = (k: number) => (curve[k + 1]![1] - curve[k]![1]) / (curve[k + 1]![0] - curve[k]![0]);
  const tangent = (k: number) => {
    if (k === 0) return slope(0);
    if (k === last) return slope(last - 1);
    const [a, b] = [slope(k - 1), slope(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [x0, y0] = curve[i]!;
  const [x1, y1] = curve[i + 1]!;
  const h = x1 - x0;
  const t = (x - x0) / h;
  const u = 1 - t;
  return y0 * (1 + 2 * t) * u * u + tangent(i) * h * t * u * u + y1 * t * t * (3 - 2 * t) - tangent(i + 1) * h * t * t * u;
}

export const spot = (ahead: number, side: number, up: number): Vec => [side, -ahead, up];

export function mirror([x, y, z]: Vec): Vec {
  return [-x, y, z];
}
