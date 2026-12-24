import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { eyes, limb, lobe, pelt, speckle } from "./pelt.ts";

const INK = 0x23222a;
const LEMON = 0xf6e27a;
const HORN = 0xe9b04a;
const SCARLET = 0xd23a2e;
const GOLD = 0xf0b832;
const COBALT = 0x2a62b0;
const PLUMAGE = { leaf: 0x7fc24a, sky: 0x5aa8d8, lemon: 0xf2d04a, snow: 0xe6eef2, plum: 0x9a8fd8 } as const;
type Plumage = keyof typeof PLUMAGE;

function budgie(plumage: Plumage): Carver {
  const a = new Carver(4201, 0.04);
  const color = PLUMAGE[plumage];
  pelt(a, [lobe([0, -0.006, 0.02], [0.03, 0.03, 0.036]), lobe([0, 0.012, -0.016], [0.024, 0.026, 0.034], 0.03), limb([0, 0.026, -0.04], [0, 0.05, -0.078], 0.014, 0.007, 0.02)], { from: [0, -0.022, 0.056], to: [0, 0.056, -0.088], girth: 0.036, rows: 22, columns: 18 }, ([, y, z], out) => (out[1] > 0.45 && z > -0.03 ? (Math.floor((z + 0.1) * 170) % 2 ? INK : LEMON) : blend(color, 0xffffff, Math.max(0, -out[1] * 0.18 - y))));
  for (const [i, long] of [0.09, 0.076, 0.062].entries()) for (const side of i === 0 ? [0] : SIDES) a.box([0.0085, 0.0028, long], [side * 0.0055 * i, 0.052 + i * 0.001, -0.07 - long / 2 + i * 0.008], i ? blend(COBALT, color, 0.3) : COBALT, 0.0012, { turn: [0.42, side * 0.05, 0] });
  for (const side of SIDES) {
    a.tube([[side * 0.011, 0.006, -0.036], [side * 0.012, 0, -0.056]], 0.003, 0xd99a8c, 6);
    for (const toe of [-0.4, 0.4]) a.tube([[side * 0.012, 0, -0.056], [side * 0.012 + toe * 0.012, -0.012, -0.057], [side * 0.012 + toe * 0.014, -0.0165, -0.063]], 0.0022, 0xd99a8c, 5);
  }
  return a;
}

function budgieHead(plumage: Plumage): Carver {
  const a = new Carver(4202, 0.02);
  const face = plumage === "sky" || plumage === "snow" || plumage === "plum" ? 0xf8f8f2 : LEMON;
  pelt(a, [lobe([0, 0, 0.013], [0.0245, 0.0255, 0.025]), lobe([0, -0.013, 0.003], [0.016, 0.014, 0.014], 0.012), lobe([0, 0.006, -0.008], [0.023, 0.022, 0.018], 0.02)], { from: [0, -0.02, 0.03], to: [0, 0.018, -0.024], girth: 0.03, rows: 22, columns: 22 }, ([, y, z], out) => (y > -0.004 && out[1] > -0.1 && Math.floor((z - y * 0.8 + 0.2) * 260) % 2 ? INK : y > 0.012 && z < 0 ? PLUMAGE[plumage] : face));
  pelt(a, [limb([0, -0.024, 0.0125], [0, -0.032, 0.0045], 0.006, 0.0028, 0.01)], { from: [0, -0.021, 0.02], to: [0, -0.033, 0], girth: 0.007, rows: 10, columns: 10 }, () => HORN);
  a.ball(0.0052, [0, -0.0265, 0.0165], plumage === "plum" || plumage === "snow" ? 0xb98a72 : 0x4a72d0, 2, { stretch: [1.45, 0.7, 0.75] });
  for (const side of SIDES) {
    for (const [x, z] of [[0.007, -0.006], [0.0145, -0.002]] as const) a.ball(0.0026, [side * x, -0.0245 + x * 0.5, z], INK, 1, { stretch: [1, 0.5, 1.2] });
    a.ball(0.0052, [side * 0.0195, -0.0165, 0.0005], 0x5a72d8, 1, { stretch: [0.45, 0.6, 1] });
  }
  eyes(a, 0.0052, [0.0195, -0.0135, 0.0165], { iris: 0xf6f2e4, rim: 0xc8c4bc });
  return a;
}

const FLIGHTS = 9;

function wing(side: -1 | 1, plumage: Plumage): Carver {
  const a = new Carver(4203, 0.03);
  const color = PLUMAGE[plumage];
  a.ball(0.026, [side * 0.02, 0.004, 0], color, 2, { stretch: [1.2, 0.62, 0.22] });
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 5; i += 1) {
    a.ball(0.0092, [side * (0.006 + i * 0.0105), -0.004 + row * 0.0085, 0.0042 - row * 0.0008], INK, 1, { stretch: [0.75, 0.85, 0.25] });
    a.ball(0.0088, [side * (0.006 + i * 0.0105), -0.0025 + row * 0.0085, 0.0052 - row * 0.0008], row < 2 ? LEMON : color, 1, { stretch: [0.62, 0.62, 0.22] });
  }
  for (let i = 0; i < FLIGHTS; i += 1) {
    const share = i / (FLIGHTS - 1);
    const lean = 0.12 + (1 - share) * 1.35;
    const long = 0.044 + share * 0.034;
    a.at([side * (0.012 + share * 0.042), 0.006, -0.0012 * i - 0.001], [0, 0, side * (lean - UP)], () => {
      a.box([0.0098, long, 0.0014], [0, long / 2, 0], i % 2 ? blend(COBALT, color, 0.55) : color, 0.0006, { taper: 0.9 });
      a.box([0.0012, long * 0.94, 0.002], [0, long / 2, 0], INK);
    });
  }
  return a;
}

function fin(a: Carver, rays: readonly (readonly [Vec, Vec])[], color: number): void {
  const sheet = rays.map(([root, tip]) => [0, 0.33, 0.66, 1].map((share): Vec => [root[0] + (tip[0] - root[0]) * share, root[1] + (tip[1] - root[1]) * share, root[2] + (tip[2] - root[2]) * share]));
  for (const side of SIDES) a.sheet(sheet, [side * 0.2, 0, 0], (row, column) => ({ color: blend(color, 0xffffff, column * 0.14 + (row % 2) * 0.12) }), 80);
}

function comet(color: number): Carver {
  const a = new Carver(4212, 0);
  pelt(a, [lobe([0, -0.004, 0], [0.03, 0.05, 0.042]), lobe([0, -0.045, -0.002], [0.021, 0.028, 0.027], 0.03), limb([0, 0.03, 0.002], [0, 0.062, 0.002], 0.02, 0.0105, 0.03)], { from: [0, -0.074, -0.002], to: [0, 0.072, 0.002], girth: 0.045, rows: 34, columns: 26 }, ([, y, z], out) => {
    if (z < -0.016) return blend(color, 0xfff6e4, 0.75);
    if (y < -0.036) return blend(color, 0xffd9a0, 0.2);
    const [row, column] = [Math.floor((y + 0.1) / 0.0088), Math.atan2(out[0], out[2]) * 3.2];
    return blend(color, 0xffffff, (column + (row % 2) * 0.5) % 1 < 0.45 ? 0.3 : 0.02);
  });
  fin(a, Array.from({ length: 8 }, (_, i): readonly [Vec, Vec] => [[0, -0.024 + i * 0.0095, 0.036 - i * 0.0026], [0, -0.012 + i * 0.0135, 0.08 - i * 0.0062]]), color);
  fin(a, Array.from({ length: 5 }, (_, i): readonly [Vec, Vec] => [[0, 0.03 + i * 0.005, -0.018 + i * 0.002], [0, 0.044 + i * 0.008, -0.052 + i * 0.005]]), color);
  for (const side of SIDES) {
    fin(a, Array.from({ length: 5 }, (_, i): readonly [Vec, Vec] => [[side * 0.024, -0.024 + i * 0.002, -0.012 + i * 0.002], [side * (0.056 - i * 0.003), -0.002 + i * 0.006, -0.03 + i * 0.008]]), color);
    a.ball(0.0092, [side * 0.0185, -0.05, 0.006], 0xfff2cc, 2, { stretch: [0.6, 1, 1] });
    a.ball(0.0058, [side * 0.0222, -0.0508, 0.0064], 0x17151a, 2, { stretch: [0.6, 1, 1], code: LACQUER_CODE });
    a.ball(0.0017, [side * 0.0252, -0.0528, 0.009], 0xffffff, 1, { glow: true });
    a.tube([[side * 0.0225, -0.03, 0.02], [side * 0.0275, -0.0265, 0.002], [side * 0.0195, -0.032, -0.017]], 0.0011, blend(color, 0x7a3a1a, 0.5), 4, { smooth: 80 });
  }
  a.ring(0.0052, 0.0019, [0, -0.0725, -0.004], 0xf0b09a, 12, 5, [UP, 0, 0]);
  return a;
}

function cometTail(color: number): Carver {
  const a = new Carver(4213, 0);
  for (const lobeAt of SIDES) fin(a, Array.from({ length: 8 }, (_, i): readonly [Vec, Vec] => [[0, 0, lobeAt * i * 0.0012], [Math.sin(i * 1.4) * 0.004, 0.064 + i * 0.006, lobeAt * (0.006 + i * 0.0092)]]), color);
  return a;
}

const BUDGIES = Object.keys(PLUMAGE) as Plumage[];
const COMETS = { ember: 0xee7a24, amber: 0xf2a534, rust: 0xdc5426, shell: 0xf3d2a4, peach: 0xf0935a } as const;
const both = <Name extends string>(names: readonly Name[], recipes: (name: Name) => Recipes): Recipes => Object.assign({}, ...names.map(recipes));

export const FEATHERED: Recipes = {
  neon: () => {
    const a = new Carver(4211, 0);
    pelt(a, [lobe([0, -0.004, 0], [0.0078, 0.021, 0.0125]), limb([0, 0.012, 0], [0, 0.03, 0.001], 0.0062, 0.0032, 0.008)], { from: [0, -0.026, 0], to: [0, 0.034, 0.001], girth: 0.012, rows: 14, columns: 12 }, ([, , z]) => (z < -0.004 ? 0xd3dde0 : 0x33475a));
    for (const side of SIDES) {
      a.tube([[side * 0.0058, -0.02, 0.0042], [side * 0.0078, -0.004, 0.0044], [side * 0.0058, 0.016, 0.0038], [side * 0.0034, 0.026, 0.003]], 0.0018, 0x4fe4ff, 4, { smooth: 80, glow: true });
      a.tube([[side * 0.0062, 0.004, -0.0032], [side * 0.0046, 0.018, -0.002], [side * 0.003, 0.03, -0.0008]], 0.002, 0xff4b3e, 4, { smooth: 80, glow: true });
      a.ball(0.0042, [side * 0.0062, -0.0175, 0.002], 0xe6f6f8, 1, { stretch: [0.5, 1, 1] });
      a.ball(0.0026, [side * 0.0076, -0.0177, 0.002], 0x17151a, 1, { stretch: [0.6, 1, 1] });
    }
    for (const lobeAt of SIDES) fin(a, Array.from({ length: 4 }, (_, i): readonly [Vec, Vec] => [[0, 0.031, lobeAt * i * 0.0008], [0, 0.044 + i * 0.0016, lobeAt * (0.0014 + i * 0.0034)]]), 0xbfd6dc);
    fin(a, Array.from({ length: 4 }, (_, i): readonly [Vec, Vec] => [[0, i * 0.003, 0.0105], [0, 0.004 + i * 0.0034, 0.019 - i * 0.0018]]), 0xbfd6dc);
    return a;
  },
  ...both(Object.keys(COMETS) as (keyof typeof COMETS)[], (name) => ({ [`comet_${name}`]: () => comet(COMETS[name]), [`comet_${name}_tail`]: () => cometTail(COMETS[name]) })),
  plec: () => {
    const a = new Carver(4214, 0);
    pelt(a, [lobe([0, -0.05, 0.022], [0.066, 0.064, 0.032]), limb([0, 0.0, 0.024], [0, 0.17, 0.02], 0.034, 0.011, 0.05)], { from: [0, -0.12, 0.014], to: [0, 0.185, 0.02], girth: 0.05, rows: 34, columns: 24 }, (point, out) => (out[2] < -0.4 ? 0xb59a80 : speckle(point, 0.016, 6) > 0.12 ? 0x8a7660 : 0x4a3f36));
    fin(a, Array.from({ length: 8 }, (_, i): readonly [Vec, Vec] => [[0, -0.012 + i * 0.009, 0.05 - i * 0.002], [0, 0.012 + i * 0.012, 0.118 - i * 0.006]]), 0x5f5144);
    for (const lobeAt of SIDES) fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[0, 0.17, 0.02 + lobeAt * i * 0.0015], [0, 0.23 + i * 0.006, 0.02 + lobeAt * (0.004 + i * 0.0092)]]), 0x5f5144);
    for (const side of SIDES) {
      fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[side * 0.05, -0.05 + i * 0.007, 0.012], [side * (0.13 - i * 0.008), -0.02 + i * 0.016, 0.01]]), 0x5f5144);
      a.ball(0.0085, [side * 0.036, -0.078, 0.046], 0xe0b04a, 2);
      a.ball(0.005, [side * 0.0385, -0.0805, 0.0505], 0x17151a, 1, { code: LACQUER_CODE });
      a.tube([[side * 0.024, -0.106, 0.004], [side * 0.05, -0.128, 0.004]], 0.0022, 0x8a7660, 5);
    }
    a.ring(0.0205, 0.0075, [0, -0.094, 0.0005], 0xcbb097, 18, 7);
    return a;
  },
  ...both(BUDGIES, (name) => ({ [`budgie_${name}`]: () => budgie(name), [`budgie_${name}_head`]: () => budgieHead(name), [`budgie_${name}_left`]: () => wing(-1, name), [`budgie_${name}_right`]: () => wing(1, name) })),
  parrot: () => {
    const a = new Carver(4221, 0.08);
    pelt(a, [lobe([0, -0.012, 0.045], [0.066, 0.064, 0.082]), lobe([0, 0.012, -0.04], [0.054, 0.054, 0.07], 0.05), ...SIDES.map((side) => limb([side * 0.056, 0.004, 0.066], [side * 0.034, 0.062, -0.13], 0.034, 0.012, 0.012))], { from: [0, -0.03, 0.135], to: [0, 0.062, -0.15], girth: 0.075, rows: 40, columns: 34 }, ([x, y, z], out) => {
      const isWing = y > -0.012 && Math.abs(x) > 0.02 && z < 0.06;
      const ragged = z + Math.sin(x * 240 + y * 160) * 0.007;
      const tone = isWing ? (ragged > 0.022 ? SCARLET : ragged > -0.03 ? GOLD : COBALT) : SCARLET;
      return blend(tone, 0x5a1a1a, (Math.floor(z * 95 + Math.floor((x + 0.2) * 70) * 0.5) % 2 ? 0.02 : 0.16) + Math.max(0, -out[2]) * 0.1);
    });
    for (const [i, [x, long, color]] of ([[0, 0.36, SCARLET], [-0.014, 0.3, SCARLET], [0.014, 0.3, SCARLET], [-0.026, 0.22, COBALT], [0.026, 0.22, COBALT]] as const).entries()) a.at([x, 0.06 + i * 0.003, -0.11], [0.3, 0, 0], () => {
      a.box([0.019, 0.004, long], [x * 0.3, 0, -long / 2], color, 0.0016, { taper: 1.3 });
      a.box([0.0018, 0.0052, long * 0.96], [x * 0.3, 0, -long / 2], blend(color, 0x1a1420, 0.4));
    });
    for (const side of SIDES) {
      for (let i = 0; i < 6; i += 1) a.box([0.011, 0.0032, 0.11 - i * 0.009], [side * (0.032 + i * 0.0062), 0.068 - i * 0.0075, -0.135 + i * 0.009], i % 2 ? COBALT : blend(COBALT, 0x4fb0c8, 0.5), 0.0014, { turn: [0.36, 0, side * 0.5] });
      a.tube([[side * 0.028, -0.012, -0.095], [side * 0.03, -0.022, -0.122]], 0.0115, 0x4a4650, 8);
      for (const toe of [-0.5, 0.5]) {
        a.tube([[side * 0.03, -0.024, -0.12], [side * 0.03 + toe * 0.018, -0.044, -0.121], [side * 0.03 + toe * 0.022, -0.05, -0.139]], 0.0066, 0x4a4650, 7, { smooth: 80 });
        a.ball(0.0045, [side * 0.03 + toe * 0.022, -0.049, -0.1465], 0x1f1d24, 1, { stretch: [0.7, 0.8, 1.7] });
      }
    }
    return a;
  },
  parrot_head: () => {
    const a = new Carver(4222, 0.05);
    pelt(a, [lobe([0, 0.002, 0.026], [0.05, 0.058, 0.052]), lobe([0, 0.01, -0.022], [0.052, 0.05, 0.036], 0.04)], { from: [0, -0.054, 0.024], to: [0, 0.066, 0.006], girth: 0.058, rows: 26, columns: 28 }, ([x, y, z], out) => {
      const isFace = Math.abs(x) > 0.02 && y < 0.004 && z > -0.012 && z < 0.05;
      return isFace ? (Math.floor((z + 0.2) * 150 + y * 60) % 3 === 0 ? 0xd98a80 : 0xfbf3e8) : blend(SCARLET, 0x5a1a1a, Math.floor(y * 100 + Math.floor((z + 0.2) * 80) * 0.5) % 2 ? 0.02 : 0.15 + out[2] * 0.02);
    });
    pelt(a, [limb([0, -0.044, 0.036], [0, -0.078, 0.026], 0.024, 0.0185, 0.02), limb([0, -0.078, 0.026], [0, -0.09, -0.012], 0.0185, 0.0035, 0.016)], { from: [0, -0.03, 0.05], to: [0, -0.096, -0.014], girth: 0.026, rows: 26, columns: 18 }, ([, , z]) => (z < 0.0 ? 0x3a3438 : 0xf0e4ca));
    pelt(a, [limb([0, -0.044, -0.002], [0, -0.066, -0.006], 0.0165, 0.008, 0.012)], { from: [0, -0.03, -0.002], to: [0, -0.076, -0.004], girth: 0.017, rows: 12, columns: 14 }, () => 0x2f2b30);
    for (const side of SIDES) a.ball(0.0026, [side * 0.0085, -0.0615, 0.0525], 0x8a7a68, 1);
    eyes(a, 0.0086, [0.0465, -0.026, 0.03], { iris: 0xf6d060, rim: 0xe9d9c8, lean: -0.2 });
    return a;
  },
};
