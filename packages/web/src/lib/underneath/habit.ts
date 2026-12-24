import type { Carver } from "../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../world/sculptor.ts";
import { SIDES, TAU, UP } from "../world/shopJoinery.ts";
import { type Habit, sittingHood, walkingHood } from "./seat.ts";

const [CLOTH, FOLD, VALLEY, DUST, FLOOR_DUST, LINING, ABYSS, ROPE, SKIN, WAX, WICK, FLAME] = [0x46362e, 0x382a24, 0x231914, 0x967c64, 0x40372f, 0x1a1210, 0x030202, 0xa08a5e, 0xc49c7e, 0xe2d5b2, 0x2a2018, 0xffb35a] as const;

interface Ring {
  readonly z: number;
  readonly wide: number;
  readonly deep: number;
  readonly back: number;
  readonly fold: number;
}

const ring = (z: number, wide: number, deep: number, back: number, fold: number): Ring => ({ z, wide, deep, back, fold });
const STANDING = [ring(0.004, 0.405, 0.38, 0.02, 0.17), ring(0.03, 0.385, 0.36, 0.02, 0.15), ring(0.1, 0.35, 0.33, 0.01, 0.13), ring(0.35, 0.31, 0.28, 0, 0.11), ring(0.7, 0.275, 0.235, 0, 0.09), ring(0.98, 0.225, 0.175, 0, 0.05), ring(1.04, 0.215, 0.165, 0, 0.03), ring(1.12, 0.24, 0.18, 0, 0.05), ring(1.32, 0.25, 0.17, 0.01, 0.03), ring(1.43, 0.18, 0.12, 0.02, 0.01), ring(1.46, 0.09, 0.08, 0.02, 0)] as const;
const SEATED = [ring(0.004, 0.34, 0.42, -0.1, 0.15), ring(0.03, 0.33, 0.41, -0.1, 0.14), ring(0.2, 0.3, 0.37, -0.11, 0.11), ring(0.44, 0.285, 0.36, -0.12, 0.07), ring(0.53, 0.27, 0.32, -0.09, 0.04), ring(0.58, 0.235, 0.21, 0, 0.03), ring(0.64, 0.215, 0.165, 0.04, 0.03), ring(0.72, 0.235, 0.18, 0.04, 0.05), ring(0.93, 0.25, 0.17, 0.05, 0.03), ring(1.03, 0.18, 0.12, 0.05, 0.01), ring(1.06, 0.09, 0.08, 0.05, 0)] as const;

function pleats(a: Carver, count: number): (angle: number) => number {
  const folds = Array.from({ length: count }, (_, i) => ({ at: ((i + 0.2 + a.random() * 0.6) / count) * TAU, wide: 0.16 + a.random() * 0.13, high: 0.55 + a.random() * 0.45 }));
  return (angle) => folds.reduce((most, { at, wide, high }) => {
    const away = Math.abs(Math.atan2(Math.sin(angle - at), Math.cos(angle - at)));
    return Math.max(most, high * Math.exp(-((away / wide) ** 2)));
  }, 0);
}

const leaning = (rings: readonly Ring[], waist: number, reach: number): readonly Ring[] => {
  const top = rings.at(-1)!.z;
  return rings.map((at) => ({ ...at, back: at.back - reach * Math.max(0, (at.z - waist) / (top - waist)) }));
};

function wrap(a: Carver, rings: readonly Ring[], columns: number, pleat: (angle: number) => number, girth: number, dusty = 0.11): void {
  const angles = Array.from({ length: columns + 1 }, (_, i) => (i / columns) * TAU);
  const rows = rings.map(({ z, wide, deep, back, fold }) => angles.map((angle): Vec => {
    const out = girth * (1 + fold * (pleat(angle) * 1.5 - 0.5));
    return [Math.cos(angle) * wide * out, back + Math.sin(angle) * deep * out, z + (z < 0.02 ? 0 : fold * 0.02 * pleat(angle * 1.7))];
  }));
  const middle = rings[Math.floor(rings.length / 2)]!;
  a.sheet(rows, [0, middle.back, middle.z], (row, column) => {
    const height = pleat((angles[column]! + angles[column + 1]!) / 2);
    const cloth = blend(VALLEY, CLOTH, 0.38 + height * 0.7);
    return { color: rings[row + 1]!.z < rings[0]!.z + dusty ? blend(cloth, FLOOR_DUST, 0.6) : cloth };
  }, 55);
}

const litFromAbove = (angle: number): number => Math.max(0, Math.min(1, 0.32 + 0.68 * Math.sin(angle))) ** 1.4;

function hood(a: Carver, at: Vec, { hoodFalls: falls, hoodDepth: depth }: Habit, isFine: boolean, big = 1): void {
  const columns = isFine ? 24 : 10;
  const angles = Array.from({ length: columns + 1 }, (_, i) => (i / columns) * TAU);
  const loop = (y: number, inner: number, tall: number, aside = 0, up = 0, brow = 0, lip = 0): Vec[] => angles.map((angle) => {
    const [across, rise] = [Math.cos(angle), Math.sin(angle)];
    const above = Math.max(0, rise);
    const thick = lip * (0.25 + 0.75 * litFromAbove(angle));
    const [wide, high] = [inner + thick, tall + thick];
    const crease = isFine ? 1 + 0.045 * Math.sin(angle * 5 + y * 26 + falls * 30) * Math.max(0, y + 0.12) * 6 : 1;
    const narrow = 1 - 0.3 * above ** 2 - 0.22 * Math.max(0, -rise) ** 2;
    return [(aside * (0.5 + rise * 0.5) + across * wide * narrow * crease) * big, (y - brow * rise) * big, (up + rise * high * (1 + 0.16 * above ** 6) * crease) * big];
  });
  const front = -0.115 - depth;
  a.at(at, [0, 0, 0], () => {
    const within = big > 1 ? [loop(0.07, 0.13, 0.145), loop(0.17, 0.001, 0.001)] : [loop(0.03, 0.06, 0.08), loop(0.04, 0.001, 0.001)];
    a.sheet([loop(front + 0.014, 0.103, 0.139, 0, 0, 0.05), loop(front + 0.06, 0.098, 0.13, 0, 0, 0.03), ...within], [0, 5, 0], (row) => (row === 0 || big > 1 ? { color: LINING } : { color: ABYSS, code: GLOW_CODE }), 70);
    const shell = [
      loop(front + 0.014, 0.103, 0.139, 0, 0, 0.05),
      loop(front, 0.103, 0.139, 0, 0, 0.052, 0.007),
      loop(front + 0.004, 0.103, 0.139, 0, 0, 0.052, 0.018),
      loop(front + 0.022, 0.103, 0.139, 0, 0, 0.048, 0.015),
      loop(front + 0.032, 0.12, 0.156, 0, 0, 0.045),
      loop(-0.05, 0.138, 0.168, falls * 0.1, 0.004, 0.02),
      loop(0.03, 0.142, 0.17, falls * 0.25, 0.002),
      loop(0.09, 0.122, 0.148, falls * 0.5, -0.012),
      loop(0.135, 0.085, 0.108, falls * 0.8, -0.036),
      loop(0.165, 0.045, 0.06, falls * 1.1, -0.07),
      loop(0.18, 0.001, 0.001, falls * 1.3, -0.12),
    ];
    a.sheet(isFine ? shell : shell.filter((_, i) => ![1, 3, 4, 7].includes(i)), [0, 0, 0], (row, column) => ({ color: row < (isFine ? 2 : 1) ? blend(VALLEY, DUST, litFromAbove(angles[column]!)) : blend(CLOTH, VALLEY, (Math.sin(angles[column]! * 5 + falls * 30) + 1) * 0.3 + (isFine && row === 3 ? 0.5 : row / 28)) }), 65);
  });
}

function collar(a: Carver, [x, y, z]: Vec, girth: number): void {
  for (const [wide, deep, up, thick, tilt] of [[0.155, 0.125, -0.05, 0.034, 0.03], [0.128, 0.112, -0.004, 0.028, 0.045]] as const) {
    const roll = Array.from({ length: 14 }, (_, i): Vec => {
      const angle = (i / 14) * TAU;
      return [x + Math.cos(angle) * wide * girth, y - 0.012 + Math.sin(angle) * deep * girth, z + up + Math.sin(angle) * tilt + 0.006 * Math.sin(angle * 3 + up * 90)];
    });
    a.tube(roll, thick, up < 0 ? CLOTH : FOLD, 5, { isClosed: true, smooth: 80 });
  }
}

function cape(a: Carver, neck: Vec, girth: number, isFine: boolean, long = 1): void {
  const [x, y, z] = neck;
  const pleat = pleats(a, 8);
  a.at([x, y, z], [0, 0, 0], () => wrap(a, [ring(-0.29 * long, 0.292, 0.2, 0, 0.1), ring(-0.275 * long, 0.305, 0.215, 0, 0.1), ring(-0.2 * long, 0.3, 0.205, 0, 0.07), ring(-0.11, 0.262, 0.178, 0, 0.03), ring(-0.05, 0.18, 0.14, 0, 0.02), ring(-0.02, 0.1, 0.09, 0, 0)], isFine ? 34 : 10, pleat, girth, 0.02));
  if (isFine) collar(a, neck, girth);
}

function sleeve(a: Carver, path: readonly [Vec, Vec, Vec], isFine: boolean, wide = 1): void {
  const columns = isFine ? 12 : 6;
  const [shoulder, elbow, wrist] = path;
  const between = (from: Vec, to: Vec, s: number): Vec => [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s, from[2] + (to[2] - from[2]) * s];
  const stations: readonly (readonly [Vec, number, number])[] = [[shoulder, 0.085, 0], [between(shoulder, elbow, 0.55), 0.075, 0], [elbow, 0.078, 0.01], [between(elbow, wrist, 0.45), 0.078, 0.03 * wide], [between(elbow, wrist, 0.85), 0.088 * wide, 0.07 * wide], [wrist, 0.094 * wide, 0.09 * wide]];
  const loops = stations.map(([at, radius, droop], i) => {
    const [before, after] = [stations[Math.max(0, i - 1)]![0], stations[Math.min(stations.length - 1, i + 1)]![0]];
    const [dx, dy, dz] = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
    const flat = Math.hypot(dx, dy) || 1;
    const long = Math.hypot(flat, dz);
    const [side, up] = [[-dy / flat, dx / flat, 0], [(-dx * dz) / (flat * long), (-dy * dz) / (flat * long), flat / long]] as const;
    return Array.from({ length: columns + 1 }, (_, k): Vec => {
      const angle = (k / columns) * TAU;
      const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * (Math.sin(angle) < 0 ? radius + droop : radius)];
      const ruck = 1 + (isFine ? 0.05 * Math.sin(angle * 4 + i * 2.1) : 0);
      return [at[0] + side[0] * c * ruck + up[0] * s, at[1] + side[1] * c * ruck + up[1] * s, at[2] + up[2] * s * ruck];
    });
  });
  a.sheet(loops, elbow, (row, column) => ({ color: row === 4 ? blend(CLOTH, DUST, 0.3) : blend(CLOTH, VALLEY, ((column * 7 + row * 3) % 5) * 0.17) }), 60);
  a.sheet([loops[5]!, loops[4]!.map((point) => between(point, wrist, 0.2)), loops[3]!.map((point) => between(point, stations[3]![0], 0.9))], elbow, () => ({ color: LINING }), 60);
}

function hand(a: Carver, wrist: Vec, side: number, fingers: readonly (readonly [Vec, Vec, Vec])[], thumb: readonly [Vec, Vec, Vec]): void {
  const [x, y, z] = wrist;
  a.tube([[x + side * 0.012, y + 0.09, z - 0.006], [x, y, z]], 0.024, SKIN, 8, { smooth: 80 });
  a.ball(0.034, [x, y - 0.035, z], SKIN, 1, { stretch: [1.05, 1.35, 0.62] });
  for (const finger of [...fingers, thumb]) {
    a.tube(finger.map(([fx, fy, fz]): Vec => [x + fx, y + fy, z + fz]), 0.0088, SKIN, 6, { smooth: 80 });
  }
}

function rope(a: Carver, waist: Ring, girth: number, isSeated = false): void {
  const around = Array.from({ length: 16 }, (_, i): Vec => [Math.cos((i / 16) * TAU) * waist.wide * girth * 1.06, waist.back + Math.sin((i / 16) * TAU) * waist.deep * girth * 1.08, waist.z + 0.008 * Math.sin(i)]);
  a.tube(around, 0.013, ROPE, 5, { isClosed: true, smooth: 80 });
  const [x, y, z] = [0.07, waist.back - waist.deep * girth * 1.1, waist.z];
  a.ball(0.026, [x, y, z], ROPE, 1, { stretch: [1.2, 0.8, 1] });
  if (isSeated) return;
  for (const [sway, long] of [[-0.02, 0.4], [0.035, 0.31]] as const) {
    a.tube([[x, y - 0.005, z], [x + sway * 0.6, y - 0.05, z - long * 0.4], [x + sway, y - 0.085, z - long]], 0.0095, ROPE, 6, { smooth: 80 });
    for (const up of [0.03, 0.09]) a.ball(0.017, [x + sway, y - 0.083, z - long + up], ROPE, 1);
    a.lathe([[0.012, 0.02], [0.02, -0.03]], [x + sway, y - 0.085, z - long], ROPE, 7, { isOpen: true });
  }
}

export function taper(a: Carver, at: Vec, tall: number, isFine = true): void {
  a.at(at, [0, 0, 0], () => {
    a.lathe([[0.021, 0], [0.02, tall * 0.5], [0.0215, tall - 0.012], [0.019, tall], [0.012, tall - 0.006], [0.002, tall - 0.008]], [0, 0, 0], WAX, isFine ? 14 : 5, { smooth: 60 });
    if (isFine) for (const [angle, long] of [[0.4, 0.7], [2.1, 0.45], [3.6, 0.9], [5.2, 0.55]] as const) {
      const [x, y] = [Math.cos(angle) * 0.02, Math.sin(angle) * 0.02];
      a.tube([[x * 0.9, y * 0.9, tall - 0.004], [x * 1.08, y * 1.08, tall * (1 - long * 0.5)], [x * 1.12, y * 1.12, tall * (1 - long)]], 0.0042, WAX, 5, { smooth: 80 });
    }
    a.tube([[0, 0, tall - 0.01], [0.001, 0, tall + 0.008], [0.004, 0, tall + 0.014]], 0.0016, WICK, 4);
  });
}

export function flame(a: Carver, [x, y, z]: Vec, sides = 12): void {
  a.lathe([[0.001, 0], [0.0085, 0.012], [0.0105, 0.022], [0.0075, 0.04], [0.0032, 0.058], [0.0003, 0.074]], [x + 0.002, y, z + 0.006], FLAME, sides, { glow: true, smooth: 80 });
}

export function candle(a: Carver, at: Vec, tall: number, isFine = true): void {
  taper(a, at, tall, isFine);
  flame(a, [at[0], at[1], at[2] + tall], isFine ? 12 : 5);
}

const GRIP = [0, 1, 2, 3].map((i): readonly [Vec, Vec, Vec] => [[0.012, -0.055, 0.024 - i * 0.0165], [-0.012, -0.082, 0.024 - i * 0.0165], [-0.036, -0.062, 0.022 - i * 0.0165]]);
const REST = [0, 1, 2, 3].map((i): readonly [Vec, Vec, Vec] => [[0.022 - i * 0.015, -0.06, 0.006], [0.024 - i * 0.0165, -0.088, 0.008], [0.025 - i * 0.017, -0.104, -0.016]]);
const flipped = ([x, y, z]: Vec): Vec => [-x, y, z];
const forSide = (side: number, fingers: readonly (readonly [Vec, Vec, Vec])[]) => (side > 0 ? fingers : fingers.map(([p, q, r]) => [flipped(p), flipped(q), flipped(r)] as const));

export function walking(a: Carver, habit: Habit, isFine: boolean): void {
  const { girth, stoop } = habit;
  const rings = leaning(STANDING, 1.04, stoop * 0.5);
  wrap(a, isFine ? rings : rings.filter((_, i) => ![1, 3, 6, 8].includes(i)), isFine ? 48 : 14, pleats(a, isFine ? 11 : 5), girth);
  const neck: Vec = [0, 0.02 - stoop * 0.5, 1.52 - stoop * 0.25];
  cape(a, neck, girth, isFine);
  hood(a, walkingHood(habit), habit, isFine);
  const held: Vec = [0, -0.36 - stoop * 0.3, 1.08];
  for (const side of SIDES) sleeve(a, [[side * 0.165 * girth, neck[1] + 0.01, 1.33 - stoop * 0.2], [side * 0.28 * girth, -0.06, 1.08], [side * 0.075, held[1] + 0.1, held[2] + (side > 0 ? 0.02 : -0.035)]], isFine);
  if (isFine) {
    rope(a, STANDING[6], girth);
    for (const side of SIDES) hand(a, [side * 0.036, held[1] + 0.055, held[2] + (side > 0 ? 0.02 : -0.05)], side, forSide(side, GRIP), side > 0 ? [[-0.018, -0.02, 0.028], [-0.034, -0.045, 0.038], [-0.036, -0.066, 0.042]] : [[0.018, -0.02, 0.028], [0.034, -0.045, 0.036], [0.034, -0.066, 0.038]]);
    a.tube([[0.012, held[1] - 0.02, held[2] + 0.07], [0.02, held[1] - 0.032, held[2] + 0.03], [0.012, held[1] - 0.036, held[2] - 0.02]], 0.006, WAX, 6, { smooth: 80 });
    a.ball(0.0085, [0.012, held[1] - 0.037, held[2] - 0.026], WAX, 1, { stretch: [1, 1, 1.5] });
  }
  candle(a, [0, held[1], held[2] - 0.1], 0.27, isFine);
}

export function sitting(a: Carver, habit: Habit, isFine: boolean): void {
  const { girth, stoop } = habit;
  const rings = leaning(SEATED, 0.64, stoop);
  wrap(a, isFine ? rings : rings.filter((_, i) => ![1, 2, 4, 6, 8].includes(i)), isFine ? 42 : 12, pleats(a, isFine ? 9 : 4), girth);
  const neck: Vec = [0, 0.05 - stoop, 1.13 - stoop * 0.25];
  cape(a, neck, girth, isFine);
  hood(a, sittingHood(habit), habit, isFine);
  for (const side of SIDES) {
    const wrist: Vec = [side * 0.085, -0.31, 0.865];
    sleeve(a, [[side * 0.165 * girth, neck[1] + 0.01, 0.94 - stoop * 0.2], [side * 0.27 * girth, -0.02, 0.79], [wrist[0] + side * 0.012, wrist[1] + 0.06, wrist[2] + 0.004]], isFine, 0.66);
    if (isFine) hand(a, wrist, side, forSide(side, REST), [[-side * 0.022, -0.02, -0.004], [-side * 0.034, -0.045, -0.006], [-side * 0.032, -0.066, -0.014]]);
  }
  if (isFine) rope(a, SEATED[6], girth, true);
}

export function waiting(a: Carver, habit: Habit): void {
  const { girth, stoop } = habit;
  wrap(a, leaning(STANDING, 1.04, stoop * 0.5), 48, pleats(a, 13), girth);
  cape(a, [0, 0.02 - stoop * 0.5, 1.52 - stoop * 0.25], girth, true);
  hood(a, walkingHood(habit), habit, true);
  rope(a, STANDING[6], girth);
  for (const side of SIDES) {
    sleeve(a, [[side * 0.17 * girth, 0.03, 1.33], [side * 0.28 * girth, 0.02, 1.02], [side * 0.3 * girth, -0.03, 0.74]], true);
    const wrist: Vec = [side * 0.3 * girth, -0.03, 0.68];
    for (let i = 0; i < 4; i += 1) a.tube([[wrist[0], wrist[1] - 0.03 + i * 0.02, wrist[2] - 0.02], [wrist[0], wrist[1] - 0.034 + i * 0.021, wrist[2] - 0.09], [wrist[0] - side * 0.008, wrist[1] - 0.036 + i * 0.021, wrist[2] - 0.15]], 0.0085, SKIN, 6, { smooth: 80 });
  }
}

export function distant(a: Carver, { girth }: Habit, isSeated: boolean): void {
  const [neck, y] = isSeated ? [1.1, 0.03] : [1.5, 0];
  a.lathe([[0.33 * girth, 0], [0.27 * girth, neck * 0.45], [0.25 * girth, neck * 0.88], [0.1, neck]], [0, isSeated ? -0.05 : 0, 0], CLOTH, 7, { smooth: 60, isOpen: true });
  a.lathe([[0.11, -0.1], [0.15, 0.04], [0.12, 0.17], [0.01, 0.23]], [0, y, neck + 0.08], CLOTH, 7, { smooth: 60, isOpen: true });
  a.quad(0.16, 0.22, [0, y - 0.155, neck + 0.1], ABYSS);
  if (!isSeated) flame(a, [0, -0.36, 1.25], 4);
}

export function mantle(a: Carver, habit: Habit): void {
  const girth = 1.3;
  wrap(a, STANDING.slice(0, -1), 42, pleats(a, 11), girth);
  cape(a, [0, 0.03, 1.56], 1.52, true, 1.7);
  rope(a, STANDING[6], girth);
  hood(a, [0, 0.05, 1.7], habit, true, 1.55);
}

export function hanging(a: Carver, habit: Habit): void {
  wrap(a, [ring(0.22, 0.2, 0.11, 0, 0.32), ring(0.26, 0.19, 0.1, 0, 0.3), ring(0.75, 0.175, 0.09, 0, 0.26), ring(1.15, 0.165, 0.085, 0, 0.16), ring(1.42, 0.17, 0.08, 0, 0.08), ring(1.58, 0.09, 0.055, 0, 0.02), ring(1.68, 0.03, 0.025, 0.03, 0)], 38, pleats(a, 8), 1);
  for (const side of SIDES) sleeve(a, [[side * 0.1, 0, 1.5], [side * 0.19, -0.01, 1.2], [side * 0.2, -0.02, 0.9]], true, 0.8);
  a.at([0, 0, 1.64], [0, 0, 0], () => wrap(a, [ring(-0.4, 0.22, 0.12, 0, 0.2), ring(-0.38, 0.23, 0.13, 0, 0.18), ring(-0.2, 0.17, 0.1, 0, 0.1), ring(-0.04, 0.07, 0.06, 0, 0.03), ring(0.03, 0.03, 0.03, 0.02, 0)], 34, pleats(a, 7), 1, 0.03));
  a.at([0, -0.1, 1.5], [UP * 0.86, 0, 0.1], () => hood(a, [0, 0, 0], habit, true, 0.92));
  a.tube([[-0.018, 0.02, 1.66], [-0.012, 0.03, 1.755], [0.012, 0.03, 1.755], [0.018, 0.02, 1.66]], 0.0055, ROPE, 6, { smooth: 80 });
}
