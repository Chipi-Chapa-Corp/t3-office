import { smooth } from "../people/form.ts";
import { type Vec, blend } from "../world/sculptor.ts";
import { onHead } from "./anatomy.ts";

export const CREAM = 0xe8d7be;
const WARM_SHADE = 0xc8a786;
const GINGER = 0xe0a068;
const RUST = 0xc27d48;
const CHARCOAL = 0x4b474d;
const SOOT = 0x37343a;

type Patch = readonly [at: Vec, size: Vec];

const fold = (seed: number) => {
  const wave = Math.sin(seed) * 43758.5453;
  return wave - Math.floor(wave);
};

export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(0, 1, x - i), smooth(0, 1, y - j), smooth(0, 1, z - k)];
  const corner = (a: number, b: number, c: number) => fold((i + a) * 12.9898 + (j + b) * 78.233 + (k + c) * 37.719);
  const row = (b: number, c: number) => corner(0, b, c) * (1 - u) + corner(1, b, c) * u;
  const slab = (c: number) => row(0, c) * (1 - v) + row(1, c) * v;
  return (slab(0) * (1 - w) + slab(1) * w) * 2 - 1;
}

const GINGER_PATCHES: readonly Patch[] = [
  [onHead([0.046, 0.087, 0.03]), [0.044, 0.047, 0.07]],
  [[0.062, 0.29, 0.02], [0.05, 0.062, 0.062]],
  [[-0.045, 0.3, -0.045], [0.05, 0.05, 0.055]],
  [[0.045, 0.21, -0.155], [0.07, 0.15, 0.1]],
  [[0.056, 0.14, -0.1], [0.045, 0.06, 0.05]],
  [[-0.055, 0.21, 0.13], [0.03, 0.045, 0.04]],
];
const CHARCOAL_PATCHES: readonly Patch[] = [
  [onHead([-0.044, 0.058, 0.044]), [0.041, 0.062, 0.075]],
  [[-0.02, 0.32, 0.045], [0.066, 0.055, 0.045]],
  [[0.0, 0.325, -0.085], [0.066, 0.06, 0.036]],
];

const TAIL_STARTS = -0.225;

function within([x, y, z]: Vec, patches: readonly Patch[]): number {
  return Math.max(...patches.map(([at, size]) => 1 - Math.hypot((x - at[0]) / size[0], (y - at[1]) / size[1], (z - at[2]) / size[2])));
}

export function calico(point: Vec, normal: Vec): number {
  const [x, y, z] = point;
  const ragged = 0.14 * noise(x * 42, y * 42, z * 26 + 5) + 0.13 * noise(x * 70, y * 70, z * 34) + 0.07 * noise(x * 190, y * 190, z * 80);
  const isTail = z < TAIL_STARTS;
  const ginger = isTail ? 1 : smooth(-0.05, 0.05, within(point, GINGER_PATCHES) + ragged);
  const charcoal = isTail ? smooth(-0.42, -0.45, z + ragged * 0.09) : smooth(-0.05, 0.05, within(point, CHARCOAL_PATCHES) + ragged);
  const stripes = smooth(0.2, 0.8, Math.sin(z * (isTail ? 115 : 190) + Math.abs(x) * 60 + ragged * 5));
  const white = blend(CREAM, WARM_SHADE, smooth(0.55, -0.8, normal[1]) * 0.8);
  const warm = blend(GINGER, RUST, stripes * 0.6 + smooth(0, 1, ragged * 3) * 0.2);
  const dark = blend(CHARCOAL, SOOT, 0.5 + ragged * 2);
  return blend(blend(white, warm, ginger), dark, charcoal);
}
