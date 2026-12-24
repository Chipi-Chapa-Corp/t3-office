import { surfaceOf } from "../../cat/melt.ts";
import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, PAINT_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { fade } from "./coat.ts";
import { eyes, limb, lobe, type Lock, locks, pelt, speckle, TINTED, web } from "./pelt.ts";

const INK = 0x23222a;
const LEMON = 0xf6e27a;
const HORN = 0xe9b04a;
const SCARLET = 0xd23a2e;
const GOLD = 0xf0b832;
const COBALT = 0x2a62b0;

const PARROT = [lobe([0, -0.012, 0.045], [0.066, 0.064, 0.082]), lobe([0, 0.012, -0.04], [0.054, 0.054, 0.07], 0.05), ...SIDES.map((side) => limb([side * 0.056, 0.004, 0.066], [side * 0.034, 0.062, -0.13], 0.034, 0.012, 0.012))];
const PARROT_HEAD = [lobe([0, 0.002, 0.026], [0.05, 0.058, 0.052]), lobe([0, 0.01, -0.022], [0.052, 0.05, 0.036], 0.04)];

function budgie(): Carver {
  const a = new Carver(4201, 0.04);
  pelt(a, [lobe([0, -0.006, 0.02], [0.03, 0.03, 0.036]), lobe([0, 0.012, -0.016], [0.024, 0.026, 0.034], 0.03), limb([0, 0.026, -0.04], [0, 0.05, -0.078], 0.014, 0.007, 0.02)], { from: [0, -0.022, 0.056], to: [0, 0.056, -0.088], girth: 0.036, rows: 16, columns: 14 }, () => TINTED);
  for (const side of [0, ...SIDES]) a.box([0.0085, 0.0028, side ? 0.07 : 0.09], [side * 0.0055, 0.052, side ? -0.098 : -0.115], side ? 0xffffff : COBALT, 0, { turn: [0.42, side * 0.05, 0], paint: side !== 0 });
  for (const side of SIDES) for (const toe of [-0.4, 0.4]) a.tube([[side * 0.011, 0.004, -0.04], [side * 0.012 + toe * 0.012, -0.012, -0.057], [side * 0.012 + toe * 0.014, -0.0165, -0.063]], 0.0025, 0xd99a8c, 4);
  return a;
}

function foldedWings(): Carver {
  const a = new Carver(4204, 0.02);
  for (const side of SIDES) {
    const [shoulder, elbow, tip]: readonly Vec[] = [[side * 0.022, 0.0, 0.034], [side * 0.0245, 0.0085, 0.0], [side * 0.0095, 0.046, -0.088]];
    const wings = [lobe(shoulder!, [0.5, 1, 1], 0.01, elbow!, [0.013, 0.0215]), lobe(elbow!, [0.5, 1, 1], 0.01, tip!, [0.0215, 0.005])];
    pelt(a, wings, { from: [side * 0.022, -0.004, 0.05], to: [side * 0.009, 0.048, -0.096], girth: 0.025, rows: 34, columns: 9, isSoft: true }, ([, y, z]) => {
      const down = (0.042 - z) / 0.135;
      if (down > 0.62) return y > 0.004 + down * 0.044 ? 0x4a5862 : INK;
      return fade(LEMON, INK, Math.sin((down * 12 + Math.cos((y - down * 0.045) * 120) * 0.6) * Math.PI), -0.15, 0.3);
    });
    for (const [i, long] of [0.05, 0.04, 0.03].entries()) a.tube([[side * (0.0225 - i * 0.0015), 0.02 + i * 0.006, -0.038], [side * 0.0125, 0.042 + i * 0.002, -0.05 - long]], 0.0009, LEMON, 3);
  }
  return a;
}

function budgieHead(): Carver {
  const a = new Carver(4202, 0.02);
  pelt(a, [lobe([0, 0, 0.013], [0.0245, 0.0255, 0.025]), lobe([0, -0.013, 0.003], [0.016, 0.014, 0.014], 0.012), lobe([0, 0.006, -0.008], [0.023, 0.022, 0.018], 0.02)], { from: [0, -0.02, 0.03], to: [0, 0.018, -0.024], girth: 0.03, rows: 34, columns: 14, isSoft: true }, ([, y, z]) => fade(LEMON, INK, Math.sin(z * 560) - Math.max(0, 0.9 - (y - 0.002) * 80), 0.05, 0.4));
  a.tube([[0, -0.024, 0.0125], [0, -0.031, 0.0085], [0, -0.0325, 0.003]], 0.005, HORN, 6, { smooth: 80 });
  a.ball(0.0052, [0, -0.0265, 0.0165], 0x4a72d0, 1, { stretch: [1.45, 0.7, 0.75] });
  for (const side of SIDES) {
    a.ball(0.0026, [side * 0.0095, -0.021, -0.004], INK, 1, { stretch: [1, 0.5, 1.2] });
    a.ball(0.0052, [side * 0.0195, -0.0165, 0.0005], 0x5a72d8, 1, { stretch: [0.45, 0.6, 1] });
  }
  eyes(a, 0.0052, [0.0195, -0.0135, 0.0165], { iris: 0x2b2226, rim: 0xf6f2e4 });
  return a;
}

const SPAN = [[0, 0.026], [0.012, 0.034], [0.026, 0.045], [0.04, 0.06], [0.052, 0.074], [0.062, 0.084], [0.068, 0.088]] as const;
const CHORD = [0, 0.1, 0.22, 0.36, 0.52, 0.76, 1] as const;

function wing(side: -1 | 1): Carver {
  const a = new Carver(4203, 0);
  const quill = SPAN.flatMap(([out, long], i) => (i + 1 < SPAN.length ? [[out, long], [(out + SPAN[i + 1]![0]) / 2, long * 0.9]] : [[out, long]]) as [number, number][]);
  const sheet = quill.map(([out, long]) => CHORD.map((share): Vec => [side * (0.004 + out), -0.014 + out * 0.12 + share * long, Math.sin(share * 2.6) * 0.0055 * (1 - out * 8)]));
  web(a, sheet, 0.0011, (row, column) => (column < 4 ? (column % 2 ? INK : LEMON) : row % 2 ? 0x3f5a8a : TINTED));
  return a;
}

function fin(a: Carver, rays: readonly (readonly [Vec, Vec])[], color: number): void {
  const sheet = rays.map(([root, tip]) => [0, 0.5, 1].map((share): Vec => [root[0] + (tip[0] - root[0]) * share, root[1] + (tip[1] - root[1]) * share, root[2] + (tip[2] - root[2]) * share]));
  web(a, sheet, 0.0009, (row) => (color === TINTED ? (row % 2 ? TINTED : 0xffd9a8) : blend(color, 0xffffff, (row % 2) * 0.2)));
}

function comet(): Carver {
  const a = new Carver(4212, 0);
  pelt(a, [lobe([0, -0.004, 0], [0.03, 0.05, 0.042]), lobe([0, -0.045, -0.002], [0.021, 0.028, 0.027], 0.03), limb([0, 0.03, 0.002], [0, 0.062, 0.002], 0.02, 0.0105, 0.03)], { from: [0, -0.074, -0.002], to: [0, 0.072, 0.002], girth: 0.045, rows: 20, columns: 18 }, (point, out) => (point[2] < -0.02 ? 0xfff0d8 : point[1] > -0.034 && out[2] < 0.75 && speckle(point, 0.0145, 7) > 0.32 ? 0xffd9a4 : TINTED));
  fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[0, -0.024 + i * 0.0133, 0.036 - i * 0.0036], [0, -0.012 + i * 0.019, 0.08 - i * 0.0087]]), TINTED);
  fin(a, Array.from({ length: 5 }, (_, i): readonly [Vec, Vec] => [[0, 0.03 + i * 0.005, -0.018 + i * 0.002], [0, 0.044 + i * 0.008, -0.052 + i * 0.005]]), TINTED);
  for (const side of SIDES) {
    fin(a, Array.from({ length: 5 }, (_, i): readonly [Vec, Vec] => [[side * 0.024, -0.024 + i * 0.002, -0.012 + i * 0.002], [side * (0.056 - i * 0.003), -0.002 + i * 0.006, -0.03 + i * 0.008]]), TINTED);
    a.ball(0.0092, [side * 0.0185, -0.05, 0.006], 0xfff2cc, 1, { stretch: [0.6, 1, 1] });
    a.ball(0.0058, [side * 0.0222, -0.0508, 0.0064], 0x17151a, 1, { stretch: [0.6, 1, 1], code: LACQUER_CODE });
    a.ball(0.0017, [side * 0.0252, -0.0528, 0.009], 0xffffff, 1, { glow: true });
    a.tube([[side * 0.0225, -0.03, 0.02], [side * 0.0275, -0.0265, 0.002], [side * 0.0195, -0.032, -0.017]], 0.0011, 0x9a4a20, 3, { smooth: 80 });
  }
  a.ring(0.0052, 0.0019, [0, -0.0725, -0.004], 0xf0b09a, 12, 5, [UP, 0, 0]);
  return a;
}

function cometTail(): Carver {
  const a = new Carver(4213, 0);
  for (const lobeAt of SIDES) fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[0, 0, lobeAt * i * 0.0012], [Math.sin(i * 1.4) * 0.004, 0.064 + i * 0.006, lobeAt * (0.006 + i * 0.0092)]]), TINTED);
  return a;
}

export const FEATHERED = {
  neon: () => {
    const a = new Carver(4211, 0);
    pelt(a, [lobe([0, -0.004, 0], [0.0078, 0.021, 0.0125]), limb([0, 0.012, 0], [0, 0.03, 0.001], 0.0062, 0.0032, 0.008)], { from: [0, -0.026, 0], to: [0, 0.034, 0.001], girth: 0.012, rows: 9, columns: 8 }, ([, , z]) => (z < -0.004 ? 0xd3dde0 : 0x587a94));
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
  comet,
  comet_tail: cometTail,
  plec: () => {
    const a = new Carver(4214, 0);
    pelt(a, [lobe([0, -0.05, 0.022], [0.066, 0.064, 0.032]), limb([0, 0.0, 0.024], [0, 0.17, 0.02], 0.034, 0.011, 0.05)], { from: [0, -0.12, 0.014], to: [0, 0.185, 0.02], girth: 0.05, rows: 22, columns: 18, isSoft: true }, (point, out) => fade(0xb59a80, fade(0x4a3f36, 0x9a856c, speckle(point, 0.013, 6), -0.05, 0.4), out[2], -0.6, -0.2));
    fin(a, Array.from({ length: 8 }, (_, i): readonly [Vec, Vec] => [[0, -0.012 + i * 0.009, 0.05 - i * 0.002], [0, 0.012 + i * 0.012, 0.118 - i * 0.006]]), 0x5f5144);
    for (const lobeAt of SIDES) fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[0, 0.17, 0.02 + lobeAt * i * 0.0015], [0, 0.23 + i * 0.006, 0.02 + lobeAt * (0.004 + i * 0.0092)]]), 0x5f5144);
    for (const side of SIDES) {
      fin(a, Array.from({ length: 6 }, (_, i): readonly [Vec, Vec] => [[side * 0.05, -0.05 + i * 0.007, 0.012], [side * (0.13 - i * 0.008), -0.02 + i * 0.016, 0.01]]), 0x5f5144);
      a.ball(0.0085, [side * 0.036, -0.078, 0.046], 0xe0b04a, 2);
      a.ball(0.005, [side * 0.0385, -0.0805, 0.0505], 0x17151a, 1, { code: LACQUER_CODE });
      a.tube([[side * 0.024, -0.106, 0.004], [side * 0.05, -0.128, 0.004]], 0.0022, 0x8a7660, 5);
    }
    a.ring(0.0205, 0.0075, [0, -0.094, 0.0005], 0xcbb097, 12, 5);
    return a;
  },
  budgie,
  budgie_head: budgieHead,
  budgie_folded: foldedWings,
  budgie_left: () => wing(-1),
  budgie_right: () => wing(1),
  parrot: () => {
    const a = new Carver(4221, 0.08);
    pelt(a, PARROT, { from: [0, -0.03, 0.135], to: [0, 0.062, -0.15], girth: 0.075, rows: 20, columns: 18 }, ([x, y, z]) => {
      const isWing = y > -0.012 && Math.abs(x) > 0.02 && z < 0.06;
      const ragged = z + Math.sin(x * 110 + y * 80) * 0.006;
      return !isWing || ragged > 0.022 ? SCARLET : ragged > -0.03 ? GOLD : COBALT;
    });
    locks(a, PARROT, SIDES.flatMap((side) => [
      ...Array.from({ length: 9 }, (_, i): Lock => ({ near: [side * (0.05 + (i % 3) * 0.02), 0.03 + (i % 3) * 0.022 - 0.022, 0.066 - Math.floor(i / 3) * 0.024], flow: [side * -0.1, 0.3, -1], long: 0.04, wide: 0.0125, loose: 0.0004, tone: i % 2 ? SCARLET : 0xdf4a38 })),
      ...Array.from({ length: 6 }, (_, i): Lock => ({ near: [side * (0.05 + (i % 3) * 0.018), 0.05 - (i % 3) * 0.02, 0.002 - Math.floor(i / 3) * 0.028], flow: [side * -0.1, 0.3, -1], long: 0.045, wide: 0.012, loose: 0.0004, tone: i % 2 ? GOLD : i < 3 ? 0xf7cd55 : 0x4f9f5a })),
    ]));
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
    pelt(a, PARROT_HEAD, { from: [0, -0.054, 0.024], to: [0, 0.066, 0.006], girth: 0.058, rows: 16, columns: 18 }, ([x, y, z]) => (Math.abs(x) > 0.016 && Math.hypot((y + 0.026) / 0.031, (z - 0.018) / 0.034) < 1 ? 0xfbf3e8 : SCARLET));
    const cheek = surfaceOf(PARROT_HEAD);
    for (const side of SIDES) for (const [i, ahead] of [-0.034, -0.026, -0.018, -0.01].entries()) {
      a.tube([0.018 - i * 0.002, 0.006, -0.006].map((high, step) => cheek([side * 0.06, ahead + step * 0.004, high], 0.0002).point), 0.0008, SCARLET, 3);
    }
    pelt(a, [limb([0, -0.044, 0.036], [0, -0.078, 0.026], 0.024, 0.0185, 0.02), limb([0, -0.078, 0.026], [0, -0.09, -0.012], 0.0185, 0.0035, 0.016)], { from: [0, -0.03, 0.05], to: [0, -0.096, -0.014], girth: 0.026, rows: 13, columns: 10 }, ([, , z]) => (z < 0.0 ? 0x3a3438 : 0xf0e4ca));
    pelt(a, [limb([0, -0.044, -0.002], [0, -0.066, -0.006], 0.0165, 0.008, 0.012)], { from: [0, -0.03, -0.002], to: [0, -0.076, -0.004], girth: 0.017, rows: 7, columns: 8 }, () => 0x2f2b30);
    for (const side of SIDES) a.ball(0.0026, [side * 0.0085, -0.0615, 0.0525], 0x8a7a68, 1);
    eyes(a, 0.0086, [0.0465, -0.026, 0.03], { iris: 0xf6d060, rim: 0xe9d9c8, lean: -0.2 });
    return a;
  },
} satisfies Recipes;
