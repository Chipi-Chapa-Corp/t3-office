import { Carver } from "../../world/carver.ts";
import { LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { fade } from "./coat.ts";
import { eyes, limb, lobe, pelt, speckle, web } from "./pelt.ts";
import { type Plume, plumes } from "./plumage.ts";

const REACH = [0, 0.3, 0.62, 0.88, 1] as const;
const VEIL = 0xffe8cc;
const FOLD = 0.07;
const STIFF: Vec = [0, 0, 0];

type Ray = readonly [root: Vec, tip: Vec];

function fin(a: Carver, count: number, rayAt: (share: number) => Ray, sag: Vec, dark: number, light: number, isBare = false): void {
  const rays = Array.from({ length: count }, (_, i) => {
    const [root, tip] = rayAt(i / (count - 1));
    const notch = i % 2 ? 0.93 : 1;
    return REACH.map((share): Vec => {
      const [far, bend] = [share * notch, share * share];
      return [root[0] + (tip[0] - root[0]) * far + sag[0] * bend + (i % 2) * 0.0008, root[1] + (tip[1] - root[1]) * far + sag[1] * bend, root[2] + (tip[2] - root[2]) * far + sag[2] * bend];
    });
  });
  web(a, rays, (row, column) => (column > 2 ? light : row % 2 ? dark : isBare ? light : 0xffffff), (column) => isBare || column > 2);
}

const COMET = [lobe([0, -0.004, 0], [0.03, 0.05, 0.042]), lobe([0, -0.045, -0.002], [0.021, 0.028, 0.027], 0.03), limb([0, 0.03, 0.002], [0, 0.062, 0.002], 0.02, 0.0105, 0.03)];
const gillAt = ([, y, z]: Vec): number => Math.hypot(y + 0.05, (z - 0.002) * 0.85) - 0.0245;

const SCALES = Array.from({ length: 9 }, (_, row) => row).flatMap((row) => Array.from({ length: 10 }, (__, i): Plume => {
  const turn = ((i + 0.5 + (row % 2) * 0.5) / 10 - 0.5) * 3.5;
  return { near: [Math.sin(turn) * 0.05, -0.02 + row * 0.0088, Math.cos(turn) * 0.05 + 0.002], flow: [0, 1, 0], long: 0.0155, wide: 0.0072 - row * 0.0003, heart: 0xd9b6a4, rim: 0xffffff };
}));

function comet(): Carver {
  const a = new Carver(4212, 0);
  pelt(a, COMET, {
    from: [0, -0.074, -0.002], to: [0, 0.072, 0.002], girth: 0.045, rows: 28, columns: 20, coat: "tinted",
    isBareAt: ([, , z]) => z < -0.021,
    liftAt: (point) => Math.max(0, 0.0014 - Math.abs(gillAt(point) + 0.002) * 0.35),
  }, (point) => {
    const [, , z] = point;
    if (z < -0.018) return 0xfff0da;
    return fade(0xffffff, 0x8f6a58, Math.max(0, z - 0.012) * 9 + Math.max(0, 0.0034 - Math.abs(gillAt(point) - 0.001)) * 260, 0, 1);
  });
  plumes(a, COMET, SCALES, true);
  fin(a, 9, (share) => [[0, -0.026 + share * 0.07, 0.039 - share * 0.022], [0, 0.0 + share * 0.09, 0.098 - share * 0.056]], [0.004, 0.022, -0.004], 0xe8c4a8, VEIL);
  fin(a, 5, (share) => [[0, 0.03 + share * 0.018, -0.02 + share * 0.007], [0, 0.056 + share * 0.03, -0.06 + share * 0.018]], [0, 0.014, 0.006], 0xe8c4a8, VEIL);
  for (const side of SIDES) {
    fin(a, 6, (share) => [[side * 0.024, -0.026 + share * 0.006, -0.012 + share * 0.007], [side * (0.066 - share * 0.012), 0.0 + share * 0.026, -0.03 + share * 0.026]], [side * -0.006, 0.02, -0.008], 0xe8c4a8, VEIL);
    fin(a, 4, (share) => [[side * 0.013, 0.004 + share * 0.01, -0.036 + share * 0.002], [side * (0.026 - share * 0.004), 0.034 + share * 0.018, -0.066 + share * 0.014]], [0, 0.012, 0.004], 0xe8c4a8, VEIL);
  }
  eyes(a, 0.0092, [0.0178, -0.05, 0.006], { iris: 0xf6d27a, rim: 0xfff2cc, pupil: 0.66, lean: -0.12 });
  a.ring(0.0052, 0.0019, [0, -0.0725, -0.004], 0xf0b09a, 12, 5, [UP, 0, 0]);
  return a;
}

const RAYS = 8;
const TAIL = 0.205;
const [NEAR, FAR] = [[0, 0.35, 0.7, 1], [0.94, 1.25, 1.6, 2, 2.4, 2.75]] as const;

function streamer(side: -1 | 1, share: number, down: number): Vec {
  const long = (TAIL * (0.62 + share * 0.38) * (Math.round(share * (RAYS - 1)) % 2 ? 0.95 : 1)) / (FOLD * 2.75);
  const far = down * FOLD * (down > 1 ? 1 + (long - 1) * ((down - 1) / 1.75) : 1);
  const spread = 0.0055 + far * (0.1 + share * 0.52) - far * far * (0.35 + share * 1.1);
  return [Math.sin(far * 26 + share * 2.2) * far * 0.07, far, side * (share * 0.0055 + spread * (0.12 + share * 0.88)) - far * far * 0.5];
}

const tailOf = (seed: number, steps: readonly number[], from: number): Carver => {
  const a = new Carver(seed, 0);
  const whitens = steps.length - 3;
  for (const side of SIDES) {
    const rays = Array.from({ length: RAYS }, (_, ray) => steps.map((down) => streamer(side, ray / (RAYS - 1), down)).map(([x, y, z]): Vec => [x, y - from, z]));
    web(a, rays, (row, column) => (from > 0 && column >= whitens ? VEIL : row % 2 ? 0xe2bba0 : 0xffffff), (column) => from > 0 && column >= whitens);
  }
  return a;
};

export const FINNED = {
  neon: () => {
    const a = new Carver(4211, 0);
    pelt(a, [lobe([0, -0.004, 0], [0.0078, 0.021, 0.0125]), limb([0, 0.012, 0], [0, 0.03, 0.001], 0.0062, 0.0032, 0.008)], { from: [0, -0.026, 0], to: [0, 0.034, 0.001], girth: 0.012, rows: 9, columns: 8 }, ([, , z]) => (z < -0.004 ? 0xd3dde0 : 0x587a94));
    for (const side of SIDES) {
      a.tube([[side * 0.0058, -0.02, 0.0042], [side * 0.0078, -0.004, 0.0044], [side * 0.0058, 0.016, 0.0038], [side * 0.0034, 0.026, 0.003]], 0.0018, 0x4fe4ff, 4, { smooth: 80, glow: true });
      a.tube([[side * 0.0062, 0.004, -0.0032], [side * 0.0046, 0.018, -0.002], [side * 0.003, 0.03, -0.0008]], 0.002, 0xff4b3e, 4, { smooth: 80, glow: true });
      a.ball(0.0042, [side * 0.0062, -0.0175, 0.002], 0xe6f6f8, 1, { stretch: [0.5, 1, 1] });
      a.ball(0.0026, [side * 0.0076, -0.0177, 0.002], 0x17151a, 1, { stretch: [0.6, 1, 1] });
    }
    for (const side of SIDES) fin(a, 4, (share) => [[0, 0.031, side * share * 0.0024], [0, 0.044 + share * 0.005, side * (0.0014 + share * 0.0102)]], STIFF, 0xa9c4cc, 0xd3e4e8, true);
    fin(a, 4, (share) => [[0, share * 0.009, 0.0105], [0, 0.004 + share * 0.01, 0.019 - share * 0.0054]], STIFF, 0xa9c4cc, 0xd3e4e8, true);
    return a;
  },
  comet,
  comet_tail: () => tailOf(4213, NEAR, 0),
  comet_veil: () => tailOf(4215, FAR, FOLD),
  plec: () => {
    const a = new Carver(4214, 0);
    pelt(a, [lobe([0, -0.05, 0.022], [0.066, 0.064, 0.032]), limb([0, 0.0, 0.024], [0, 0.17, 0.02], 0.034, 0.011, 0.05)], { from: [0, -0.12, 0.014], to: [0, 0.185, 0.02], girth: 0.05, rows: 22, columns: 18, isSoft: true }, (point, out) => fade(0xb59a80, fade(0x4a3f36, 0x9a856c, speckle(point, 0.013, 6), -0.05, 0.4), out[2], -0.6, -0.2));
    fin(a, 8, (share) => [[0, -0.012 + share * 0.063, 0.05 - share * 0.014], [0, 0.012 + share * 0.084, 0.118 - share * 0.042]], [0, 0.012, 0], 0x4f4238, 0x7d6b58, true);
    for (const side of SIDES) fin(a, 6, (share) => [[0, 0.17, 0.02 + side * share * 0.0075], [0, 0.23 + share * 0.03, 0.02 + side * (0.004 + share * 0.046)]], STIFF, 0x4f4238, 0x7d6b58, true);
    for (const side of SIDES) {
      fin(a, 6, (share) => [[side * 0.05, -0.05 + share * 0.035, 0.012], [side * (0.13 - share * 0.04), -0.02 + share * 0.08, 0.01]], [0, 0.014, 0], 0x4f4238, 0x7d6b58, true);
      a.ball(0.0085, [side * 0.036, -0.078, 0.046], 0xe0b04a, 2);
      a.ball(0.005, [side * 0.0385, -0.0805, 0.0505], 0x17151a, 1, { code: LACQUER_CODE });
      a.tube([[side * 0.024, -0.106, 0.004], [side * 0.05, -0.128, 0.004]], 0.0022, 0x8a7660, 5);
    }
    a.ring(0.0205, 0.0075, [0, -0.094, 0.0005], 0xcbb097, 12, 5);
    return a;
  },
} satisfies Recipes;
