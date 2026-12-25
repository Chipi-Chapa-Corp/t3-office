import { mix } from "../../world/sculptor.ts";

export const RINGS = 16;
export const RADIUS = { least: 0.02, most: 0.16 } as const;
export const WALL = 0.011;
const VOLUME = 0.0016;
const TALLEST = 0.46;
const SOLID_WALL = 0.03;
const LUMP = 0.075;
const DIGITS = 36;
const FINGERS = 0.13;
const PRESSES = 0.075;
const RISES = 0.42;
const RELAXES = 5;
const STEEPEST = 0.55;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export interface Clay {
  readonly radii: readonly number[];
  readonly raised: number;
}

export interface Hands {
  readonly level: number;
  readonly push: number;
  readonly lift: number;
}

export const LUMP_OF_CLAY: Clay = { radii: Array.from({ length: RINGS }, (_, i) => LUMP * (1 - 0.34 * (i / (RINGS - 1)) ** 3)), raised: 0 };

export function innerRadius(radius: number, raised: number): number {
  return Math.max(0.004, radius - mix(SOLID_WALL, WALL, raised));
}

export function heightOf({ radii, raised }: Clay): number {
  const area = radii.reduce((sum, radius) => sum + radius * radius - raised * innerRadius(radius, raised) ** 2, 0) / radii.length;
  return Math.min(TALLEST, VOLUME / (Math.PI * area));
}

export function radiusAt({ radii }: Clay, level: number): number {
  const along = clamp(level, 0, 1) * (radii.length - 1);
  const i = Math.min(radii.length - 2, Math.floor(along));
  const share = along - i;
  const [a, b, c, d] = [radii[Math.max(0, i - 1)]!, radii[i]!, radii[i + 1]!, radii[Math.min(radii.length - 1, i + 2)]!];
  return clamp(b + 0.5 * share * (c - a + share * (2 * a - 5 * b + 4 * c - d + share * (3 * (b - c) + d - a))), RADIUS.least, RADIUS.most);
}

function relaxed(radii: readonly number[], touch: (ring: number) => number, steepest: number, share: number): number[] {
  const smooth = radii.map((radius, i) => {
    const middle = ((radii[i - 1] ?? radius) + (radii[i + 1] ?? radius)) / 2;
    return radius + (middle - radius) * share * touch(i);
  });
  for (let i = 1; i < smooth.length; i += 1) smooth[i] = clamp(smooth[i]!, smooth[i - 1]! - steepest, smooth[i - 1]! + steepest);
  return smooth;
}

export function shapeClay(clay: Clay, { level, push, lift }: Hands, dt: number): Clay {
  const touch = (ring: number) => Math.exp(-(((ring / (RINGS - 1) - level) / FINGERS) ** 2));
  const pressed = clay.radii.map((radius, ring) => clamp(radius + push * PRESSES * touch(ring) * dt, RADIUS.least, RADIUS.most));
  const steepest = (heightOf(clay) / (RINGS - 1)) / STEEPEST;
  return {
    radii: relaxed(pressed, touch, steepest, push === 0 && lift === 0 ? 0 : Math.min(1, RELAXES * dt)),
    raised: clamp(clay.raised + Math.max(0, lift) * RISES * dt, 0, 1),
  };
}

const digitOf = (share: number) => Math.round(clamp(share, 0, 1) * (DIGITS - 1)).toString(DIGITS);
const shareOf = (digit: string) => parseInt(digit, DIGITS) / (DIGITS - 1);

export function writeClay({ radii, raised }: Clay): string {
  return radii.map((radius) => digitOf((radius - RADIUS.least) / (RADIUS.most - RADIUS.least))).join("") + digitOf(raised);
}

export function readClay(text: string): Clay {
  const shares = [...text].map(shareOf);
  return { radii: shares.slice(0, RINGS).map((share) => mix(RADIUS.least, RADIUS.most, share)), raised: shares[RINGS]! };
}
