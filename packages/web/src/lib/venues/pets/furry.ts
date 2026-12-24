import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { eyes, limb, lobe, pelt, speckle, type Tone } from "./pelt.ts";

const NOSE = 0xe79a94;
const INNER = 0xf0b8a8;
const CREAM = 0xfaf1e2;
const TOE = 0xf0b9a6;
const GINGER = 0xb96a35;
const TREACLE = 0x43322b;
const HONEY = 0xe3ac68;

const biscuit: Tone = ([x, y, z]) => (Math.abs(y + 0.045) < 0.034 + Math.sin(x * 60) * 0.006 || z < -0.045 ? CREAM : blend(GINGER, 0xd08a4c, Math.max(0, -z * 6)));
const pip: Tone = (point) => {
  const patch = speckle(point, 0.052, 3);
  return patch > 0.2 ? TREACLE : patch < -0.18 ? CREAM : 0xc77a3e;
};
const duchess: Tone = ([, , z]) => blend(HONEY, CREAM, z < -0.02 ? 0.7 : 0.15);

function pigBody(a: Carver, tone: Tone): void {
  pelt(a, [lobe([0, -0.058, 0.004], [0.08, 0.088, 0.082]), lobe([0, 0.05, 0], [0.092, 0.105, 0.09], 0.04), lobe([0, -0.004, 0.02], [0.08, 0.12, 0.074], 0.04), ...SIDES.map((side) => lobe([side * 0.054, 0.068, -0.03], [0.042, 0.062, 0.05], 0.03)), ...SIDES.map((side) => lobe([side * 0.05, -0.07, -0.036], [0.03, 0.04, 0.042], 0.03))], { from: [0, -0.15, 0], to: [0, 0.16, 0], girth: 0.12, rows: 22, columns: 24 }, tone);
}

function pigHead(tone: Tone): Carver {
  const a = new Carver(4102, 0.04);
  pelt(a, [lobe([0, 0.0, 0.006], [0.058, 0.06, 0.058]), lobe([0, -0.055, -0.004], [0.04, 0.052, 0.042], 0.035), lobe([0, -0.088, -0.012], [0.03, 0.026, 0.026], 0.02), ...SIDES.map((side) => lobe([side * 0.024, -0.05, -0.026], [0.03, 0.038, 0.026], 0.02))], { from: [0, -0.118, -0.008], to: [0, 0.062, 0.004], girth: 0.07, rows: 20, columns: 22 }, tone);
  a.ball(0.0095, [0, -0.114, -0.004], NOSE, 2, { stretch: [1.35, 0.6, 0.85], code: LACQUER_CODE });
  for (const side of SIDES) {
    a.ball(0.0024, [side * 0.0052, -0.1192, -0.0035], 0x9a5450, 1, { stretch: [0.8, 0.6, 1.2] });
    a.at([side * 0.051, 0.012, 0.038], [0.4, side * 0.95, side * 0.4], () => {
      a.ball(0.03, [0, 0, 0], tone([side * 0.05, 0.02, 0.05], [0, 0, 1]), 2, { stretch: [0.86, 0.16, 0.86] });
      a.ball(0.024, [0, -0.0042, -0.001], INNER, 2, { stretch: [0.86, 0.14, 0.86] });
      for (const curl of [-0.4, 0.3]) a.tube([[curl * 0.02, -0.006, -0.012], [curl * 0.03, -0.0085, 0.012]], 0.0011, CREAM, 3);
    });
    for (let i = 0; i < 4; i += 1) a.tube([[side * 0.022, -0.1, -0.012 + i * 0.004], [side * 0.05, -0.108, -0.016 + i * 0.009], [side * 0.074, -0.1, -0.024 + i * 0.013]], 0.0006, 0xffffff, 3);
  }
  for (const side of SIDES) a.box([0.005, 0.003, 0.009], [side * 0.003, -0.107, -0.031], CREAM, 0.001);
  eyes(a, 0.0125, [0.045, -0.048, 0.014]);
  return a;
}

const headOf = (tone: Tone): Tone => ([x, y, z], out) => (Math.abs(x) < 0.011 + Math.max(0, -y - 0.03) * 0.3 || y < -0.092 ? CREAM : tone([x, y + 0.2, z + 0.06], out));

function longHair(isGroomed: boolean): Carver {
  const a = new Carver(4104, 0.05);
  pigBody(a, duchess);
  const tones = [0xd99a52, HONEY, 0xf0cf9c, 0xc98a48] as const;
  const [rows, layers] = [15, isGroomed ? 3 : 2];
  for (let row = 0; row < rows; row += 1) {
    const y = -0.125 + row * 0.0185;
    const wide = Math.sqrt(Math.max(0.1, 1 - (y / 0.19) ** 2));
    for (let layer = 0; layer < layers; layer += 1) for (const side of SIDES) {
      const wild = isGroomed ? 0 : a.random() - 0.5;
      const long = isGroomed ? 1 : 0.55 + a.random() * 0.4;
      const start = 0.09 * wide - layer * 0.03;
      const lean = (y > 0.05 ? 0.03 : 0) + wild * 0.08;
      const out = 0.1 * wide + layer * 0.004 + Math.abs(wild) * 0.035;
      a.tube([[side * (0.006 + layer * 0.034), y, start], [side * out * 0.78, y + lean * 0.3, start * 0.72 + wild * 0.03], [side * out * 1.06, y + lean * 0.7, -0.012], [side * (out * 1.08 + wild * 0.03), y + lean, -0.012 - 0.066 * long]], isGroomed ? 0.0085 : 0.0062, tones[(row * 3 + layer + (side > 0 ? 1 : 0)) % tones.length]!, 5, { smooth: 80 });
    }
  }
  return a;
}

function paws(seed: number, [x, y, z]: Vec, { wide, long, pad }: { readonly wide: number; readonly long: number; readonly pad: number }, color: number): Carver {
  const a = new Carver(seed, 0.02);
  for (const side of SIDES) {
    a.tube([[side * x, y, z], [side * x, y - long * 0.1, z - 0.018], [side * x, y - long * 0.3, -pad * 1.9 + z]], wide * 0.8, color, 9, { smooth: 80 });
    a.ball(wide, [side * x, y - long * 0.5, z - pad * 2], color, 2, { stretch: [0.95, long / wide * 0.62, 0.7] });
    for (const toe of [-0.55, 0, 0.55]) {
      const at: Vec = [side * x + toe * wide, y - long * 0.98, z - pad * 2.15];
      a.ball(wide * 0.36, at, color, 1, { stretch: [0.9, 1.3, 0.85] });
      a.ball(wide * 0.13, [at[0], at[1] - wide * 0.44, at[2] - wide * 0.08], 0x6a5348, 1, { stretch: [0.7, 1.7, 0.7] });
    }
  }
  return a;
}

const thistle: Tone = ([, , z], out) => (out[2] < -0.55 || z < -0.05 ? CREAM : blend(0x9b7b5e, 0x6f5542, Math.max(0, out[2]) * 0.8));
const dot: Tone = ([x, y, z], out) => (Math.abs(x) < 0.013 + Math.sin(y * 70) * 0.004 && out[2] > 0.35 && y > -0.12 ? 0x2f2a30 : Math.abs(x) > 0.05 && speckle([x, y, z], 0.018, 5) > 0.42 ? 0x2f2a30 : 0xfbf7ef);
const button: Tone = ([, y, z], out) => (y < -0.13 || out[2] < -0.6 ? CREAM : blend(0x7d7680, 0x5a545e, Math.max(0, out[2] + z * 2) * 0.7));

function rabbitBody(tone: Tone): Carver {
  const a = new Carver(4111, 0.06);
  pelt(a, [lobe([0, 0.03, 0.03], [0.09, 0.115, 0.1]), lobe([0, -0.085, 0.048], [0.066, 0.085, 0.078], 0.05), lobe([0, -0.135, 0.085], [0.045, 0.045, 0.05], 0.04), ...SIDES.map((side) => lobe([side * 0.066, 0.04, 0.0], [0.042, 0.082, 0.07], 0.022)), ...SIDES.map((side) => lobe([side * 0.034, -0.12, 0.018], [0.03, 0.036, 0.05], 0.025))], { from: [0, -0.18, 0.06], to: [0, 0.15, 0.02], girth: 0.13, rows: 26, columns: 26 }, tone);
  for (let i = 0; i < 9; i += 1) a.ball(0.021, [Math.sin(i * 2.4) * 0.017, 0.148 + Math.cos(i * 1.3) * 0.009, 0.034 + Math.cos(i * 2.4) * 0.017], i % 3 ? 0xffffff : CREAM, 1, { rough: 0.2 });
  return a;
}

const DOT_FACE: Tone = ([x, y, z]) => (Math.hypot(Math.abs(x) - 0.052, y + 0.036, z - 0.038) < 0.024 || (y < -0.085 && Math.abs(x) < 0.026) || (y > 0.02 && z > 0.05) ? 0x2f2a30 : 0xfbf7ef);
const THISTLE_FACE: Tone = ([x, y, z]) => (y < -0.082 || z < -0.012 || Math.abs(Math.hypot(Math.abs(x) - 0.052, y + 0.036, z - 0.038) - 0.021) < 0.006 ? CREAM : blend(0x9b7b5e, 0x7d6049, Math.max(0, z * 9)));
const BUTTON_FACE: Tone = ([x, y, z]) => (Math.abs(x) < 0.009 || y < -0.09 || z < -0.02 ? CREAM : blend(0x7d7680, 0x5a545e, Math.max(0, z * 9)));

function rabbitHead(tone: Tone): Carver {
  const a = new Carver(4112, 0.04);
  pelt(a, [lobe([0, 0.002, 0.026], [0.054, 0.062, 0.058]), lobe([0, -0.058, 0.012], [0.036, 0.05, 0.038], 0.035), ...SIDES.map((side) => lobe([side * 0.027, -0.034, 0.002], [0.034, 0.046, 0.034], 0.02)), ...SIDES.map((side) => lobe([side * 0.0125, -0.094, 0.003], [0.0165, 0.017, 0.0145], 0.008))], { from: [0, -0.116, 0.008], to: [0, 0.064, 0.026], girth: 0.07, rows: 24, columns: 24 }, tone);
  a.ball(0.0078, [0, -0.1105, 0.0145], NOSE, 2, { stretch: [1.35, 0.62, 0.8], code: LACQUER_CODE });
  a.tube([[0, -0.1125, 0.009], [0, -0.111, 0.0005]], 0.0011, 0x9a5450, 4);
  for (const side of SIDES) for (let i = 0; i < 5; i += 1) a.tube([[side * 0.02, -0.1, 0.001 + i * 0.002], [side * 0.052, -0.108, i * 0.007 - 0.01], [side * 0.086, -0.096, i * 0.012 - 0.022]], 0.0006, 0xffffff, 3);
  eyes(a, 0.0142, [0.0485, -0.036, 0.038]);
  return a;
}

type Stand = (side: number) => readonly [Vec, Vec];
const lop: Stand = (side) => [[side * 0.066, 0.002, -0.03], [0.1, side * 0.2, side * -0.18]];
const upright: Stand = (side) => [[side * 0.025, 0.016, 0.074], [-0.24, side * 0.17, 0]];

function ears(seed: number, stand: Stand, outer: number): Carver {
  const a = new Carver(seed, 0.04);
  const [rows, across] = [11, 8];
  for (const side of SIDES) {
    const [at, turn] = stand(side);
    a.at(at, turn, () => {
      for (const [depth, color] of [[0, outer], [-0.0035, INNER]] as const) {
        const sheet = Array.from({ length: rows }, (_, row) => {
          const up = row / (rows - 1);
          const wide = 0.031 * Math.sin(Math.PI * Math.min(1, 0.16 + up * 0.82)) ** 0.7 * (depth === 0 ? 1 : 0.8);
          return Array.from({ length: across + 1 }, (_, i): Vec => {
            const share = (i / across) * 2 - 1;
            return [share * wide, (1 - share * share) * 0.013 + depth + Math.sin(up * 2.4) * -0.006, -0.082 + up * 0.17];
          });
        });
        for (const inside of [0.2, -0.2]) a.sheet(sheet, [0, inside, 0], () => ({ color: inside > 0 ? color : outer }), 80);
      }
    });
  }
  return a;
}

function hamsterTone([x, y, z]: Vec, out: Vec): number {
  return out[2] < -0.3 || z < -0.018 ? CREAM : Math.abs(x) < 0.006 && out[2] > 0.5 ? 0x7a4a26 : blend(0xe0954a, 0xf0b878, Math.min(1, Math.max(0, 0.5 - y * 5)));
}

const SCUTES: readonly Vec[] = [
  ...[-0.1, -0.034, 0.034, 0.1].map((y): Vec => [0, y, 0.2]),
  ...SIDES.flatMap((side) => [-0.085, -0.028, 0.03, 0.088].map((y): Vec => [side * 0.095, y, 0.09])),
  ...Array.from({ length: 18 }, (_, i): Vec => [Math.sin((i / 18) * TAU) * 0.18, Math.cos((i / 18) * TAU) * 0.2, -0.02]),
];

function scuteAt([x, y, z]: Vec): { readonly nearest: number; readonly margin: number } {
  const [first, second] = SCUTES.map(([sx, sy, sz]) => Math.hypot(x - sx, y - sy, (z - sz) * 0.8)).toSorted((one, other) => one - other);
  return { nearest: first!, margin: second! - first! };
}

export const FURRY = {
  pig_biscuit: () => {
    const a = new Carver(4101, 0.05);
    pigBody(a, biscuit);
    return a;
  },
  pig_pip: () => {
    const a = new Carver(4106, 0.05);
    pigBody(a, pip);
    return a;
  },
  pig_scruffy: () => longHair(false),
  pig_groomed: () => longHair(true),
  pig_biscuit_head: () => pigHead(headOf(() => GINGER)),
  pig_duchess_head: () => {
    const a = pigHead(headOf(() => HONEY));
    for (let i = 0; i < 16; i += 1) {
      const turn = (i / 16) * TAU;
      a.tube([[0, 0.012, 0.062], [Math.sin(turn) * 0.022, 0.012 - Math.cos(turn) * 0.022, 0.072], [Math.sin(turn) * 0.045, 0.014 - Math.cos(turn) * 0.044, 0.056]], 0.0052, i % 3 ? HONEY : 0xf0cf9c, 4, { smooth: 80 });
    }
    return a;
  },
  pig_pip_head: () => pigHead(headOf((point) => (point[0] > 0 ? TREACLE : 0xc77a3e))),
  pig_bow: () => {
    const a = new Carver(4105, 0.02);
    for (const side of SIDES) {
      a.at([side * 0.004, -0.004, 0.082], [0.15, side * -0.3, 0], () => {
        a.lathe([[0.004, 0], [0.012, 0.008], [0.0165, 0.02], [0.0145, 0.031], [0.004, 0.034]], [0, 0, 0], 0xd9536a, 12, { turn: [0, side * UP, 0], stretch: [1, 0.5, 1], smooth: 70 });
        a.tube([[side * 0.004, -0.0065, 0], [side * 0.024, -0.0085, 0.001]], 0.0016, 0xa83c52, 4);
      });
      a.tube([[0, -0.006, 0.08], [side * 0.01, -0.014, 0.07], [side * 0.017, -0.02, 0.056]], 0.0042, 0xc74860, 5, { smooth: 80 });
    }
    a.ball(0.0068, [0, -0.007, 0.082], 0xb83a54, 2);
    return a;
  },
  pig_feet: () => paws(4103, [0.046, 0, -0.004], { wide: 0.0145, long: 0.026, pad: 0.018 }, TOE),
  rabbit_thistle: () => rabbitBody(thistle),
  rabbit_dot: () => rabbitBody(dot),
  rabbit_button: () => rabbitBody(button),
  rabbit_thistle_head: () => rabbitHead(THISTLE_FACE),
  rabbit_dot_head: () => rabbitHead(DOT_FACE),
  rabbit_button_head: () => rabbitHead(BUTTON_FACE),
  rabbit_thistle_ears: () => ears(4113, upright, 0x86684f),
  rabbit_dot_ears: () => ears(4117, upright, 0x2f2a30),
  rabbit_button_ears: () => ears(4114, lop, 0x5f5963),
  rabbit_fore: () => paws(4115, [0.031, -0.004, 0], { wide: 0.018, long: 0.036, pad: 0.036 }, CREAM),
  rabbit_hind: () => paws(4116, [0.07, 0.02, -0.004], { wide: 0.022, long: 0.082, pad: 0.018 }, CREAM),
  hamster: () => {
    const a = new Carver(4121, 0.03);
    pelt(a, [lobe([0, -0.012, 0], [0.044, 0.05, 0.044]), lobe([0, 0.022, -0.002], [0.05, 0.05, 0.047], 0.03), ...SIDES.map((side) => lobe([side * 0.026, 0.032, -0.02], [0.022, 0.03, 0.024], 0.015))], { from: [0, -0.062, 0], to: [0, 0.074, 0], girth: 0.06, rows: 18, columns: 20 }, hamsterTone);
    a.ball(0.0065, [0, 0.074, -0.008], INNER, 1);
    return a;
  },
  hamster_head: () => {
    const a = new Carver(4122, 0.02);
    pelt(a, [lobe([0, -0.004, 0.002], [0.038, 0.04, 0.036]), lobe([0, -0.042, -0.006], [0.015, 0.018, 0.014], 0.024), ...SIDES.map((side) => lobe([side * 0.022, -0.024, -0.014], [0.022, 0.024, 0.02], 0.016))], { from: [0, -0.062, -0.004], to: [0, 0.036, 0.002], girth: 0.046, rows: 18, columns: 20 }, ([x, y, z]) => (z < -0.012 || y < -0.05 ? CREAM : Math.abs(Math.abs(x) - 0.03) < 0.004 && y > -0.03 ? 0x5a3a24 : 0xe0954a));
    for (const side of SIDES) {
      a.at([side * 0.027, 0.004, 0.036], [0.35, side * 0.5, side * 0.3], () => {
        a.ball(0.0165, [0, 0, 0], 0xb8743c, 2, { stretch: [0.9, 0.26, 1] });
        a.ball(0.013, [0, -0.003, 0], INNER, 2, { stretch: [0.9, 0.2, 1] });
      });
      for (let i = 0; i < 4; i += 1) a.tube([[side * 0.01, -0.054, -0.006 + i * 0.002], [side * 0.046, -0.056, i * 0.009 - 0.018]], 0.0005, 0xffffff, 3);
    }
    a.ball(0.0052, [0, -0.06, -0.002], NOSE, 2, { stretch: [1.25, 0.7, 0.85], code: LACQUER_CODE });
    for (const side of SIDES) a.box([0.0028, 0.002, 0.005], [side * 0.0016, -0.0565, -0.0145], 0xfff2c8, 0.0006);
    eyes(a, 0.0092, [0.0275, -0.032, 0.012]);
    return a;
  },
  hamster_feet: () => {
    const a = new Carver(4123, 0.01);
    for (const side of SIDES) for (const out of [-0.04, 0.034]) {
      a.ball(0.0095, [side * 0.027, out, -0.009], TOE, 2, { stretch: [0.9, 1.35, 0.6] });
      for (const toe of [-0.6, 0, 0.6]) a.ball(0.0034, [side * 0.027 + toe * 0.009, out - 0.0125, -0.0115], TOE, 1, { stretch: [0.8, 1.6, 0.8] });
    }
    return a;
  },
  tortoise: () => {
    const a = new Carver(4131, 0.08);
    pelt(a, [lobe([0, 0, 0], [0.128, 0.155, 0.112]), lobe([0, 0, -0.022], [0.142, 0.17, 0.034], 0.02)], { from: [0, -0.18, -0.01], to: [0, 0.18, -0.01], girth: 0.16, rows: 44, columns: 48, liftAt: (point) => (point[2] > -0.03 ? Math.min(0.006, scuteAt(point).margin * 0.42) - 0.003 : 0) }, (point) => {
      if (point[2] < -0.034) return 0xd8c284;
      const { nearest, margin } = scuteAt(point);
      if (margin < 0.006) return 0x3f3222;
      return blend([0x6f5a30, 0x8f7638, 0x7a6433][Math.floor(nearest / 0.0085) % 3]!, 0xd9b45a, Math.max(0, 0.75 - nearest * 9 + (Math.floor(point[0] * 90) % 3 === 0 ? 0.12 : 0)));
    });
    a.ball(0.013, [0, 0.172, -0.034], 0x7d8a4e, 2, { stretch: [0.7, 1.5, 0.7] });
    return a;
  },
  tortoise_head: () => {
    const a = new Carver(4132, 0.03);
    pelt(a, [limb([0, 0.05, -0.014], [0, -0.026, 0.014], 0.022, 0.019), lobe([0, -0.048, 0.022], [0.027, 0.034, 0.024], 0.016), lobe([0, -0.074, 0.016], [0.018, 0.016, 0.015], 0.012)], { from: [0, 0.07, -0.02], to: [0, -0.092, 0.018], girth: 0.034, rows: 28, columns: 18 }, (point) => (point[1] < -0.079 ? 0x5d5f3a : speckle(point, 0.0085, 2) > 0.25 ? 0x687242 : point[2] < 0.008 ? 0xb3b57c : 0x8d9a5a));
    for (const side of SIDES) a.ball(0.0016, [side * 0.004, -0.0905, 0.021], 0x2b2a1c, 1);
    a.tube([[-0.0145, -0.071, 0.01], [0, -0.0895, 0.0105], [0.0145, -0.071, 0.01]], 0.0008, 0x4a4a2c, 4);
    eyes(a, 0.0062, [0.0225, -0.058, 0.03], { iris: 0x4a3416, rim: 0x5d6638 });
    return a;
  },
  tortoise_feet: () => {
    const a = new Carver(4133, 0.03);
    for (const side of SIDES) {
      const leg = [limb([side * 0.074, 0.006, 0.004], [side * 0.104, -0.004, -0.024], 0.03, 0.026), lobe([side * 0.108, -0.01, -0.04], [0.028, 0.032, 0.015], 0.014)];
      a.at([0, 0, 0], [0, 0, 0], () => pelt(a, leg, { from: [side * 0.092, 0, 0.034], to: [side * 0.106, -0.006, -0.056], girth: 0.036, rows: 14, columns: 16 }, (point) => (speckle(point, 0.0075, 8) > 0.15 ? 0x5f6a3c : 0x8d9a5a)));
      for (const toe of [-0.018, -0.006, 0.006, 0.018]) a.ball(0.0046, [side * 0.108 + toe, -0.0405 + Math.abs(toe) * 0.3, -0.045], 0xe6dcb4, 1, { stretch: [0.7, 1.5, 0.8] });
    }
    return a;
  },
  moss: () => {
    const a = new Carver(4141, 0.08);
    pelt(a, [lobe([0, 0, 0], [0.118, 0.112, 0.118]), lobe([0, -0.05, -0.045], [0.075, 0.062, 0.052], 0.04), ...SIDES.map((side) => limb([side * 0.095, -0.02, -0.03], [side * 0.1, -0.075, -0.07], 0.026, 0.02, 0.02))], { from: [0, -0.13, -0.01], to: [0, 0.13, 0.0], girth: 0.13, rows: 26, columns: 28 }, (point) => (point[1] < -0.07 && point[2] < 0.012 ? 0xd8cda0 : speckle(point, 0.03, 4) > 0.1 ? 0x567f43 : 0x739f50));
    for (let i = 0; i < 150; i += 1) {
      const [turn, high] = [i * 2.4, 1 - (i / 150) * 1.65];
      const wide = Math.sqrt(1 - Math.min(1, high * high));
      const at: Vec = [Math.sin(turn) * wide * 0.112, Math.cos(turn) * wide * 0.106, high * 0.112];
      if (at[1] < -0.06 && high < 0.62) continue;
      a.leaf(0.028 + a.random() * 0.02, 0.013, at, [high * 1.35 + (a.random() - 0.5) * 0.5, 0, -turn + (a.random() - 0.5)], blend(0x7fae52, 0xc5dc8a, a.random()), 0x466f38, 0.2);
    }
    a.ball(0.0078, [0, -0.1115, 0.002], 0x3c3226, 2, { stretch: [1.35, 0.6, 0.85], code: LACQUER_CODE });
    a.tube([[-0.024, -0.106, -0.021], [-0.01, -0.112, -0.0275], [0.01, -0.112, -0.0275], [0.024, -0.106, -0.021]], 0.0014, 0x6b5a3a, 4, { smooth: 80 });
    for (const [x, y, high, size] of [[0.05, 0.03, 0.1, 1], [0.022, 0.056, 0.094, 0.75], [-0.058, 0.045, 0.082, 0.85]] as const) {
      a.tube([[x, y, high], [x * 1.08, y, high + 0.018 * size], [x * 1.05, y, high + 0.036 * size]], 0.0046 * size, 0xf2ead0, 8, { smooth: 80 });
      a.lathe([[0.004, 0.002], [0.019, -0.002], [0.02, 0.003], [0.0165, 0.012], [0.008, 0.018], [0, 0.019]].map(([radius, up]): [number, number] => [radius! * size, up! * size]), [x * 1.05, y, high + 0.034 * size], 0x7fe6cf, 16, { smooth: 60, glow: true });
    }
    return a;
  },
  moss_eyes: () => {
    const a = new Carver(4142, 0);
    for (const side of SIDES) {
      a.ball(0.0245, [side * 0.042, 0, 0], 0xffd66b, 3, { stretch: [0.9, 0.5, 1.12], glow: true });
      a.ring(0.0205, 0.0022, [side * 0.042, -0.0065, 0], 0xf2a33a, 20, 5, [UP, 0, 0]);
      a.ball(0.0125, [side * 0.042, -0.0085, 0], 0x17151a, 2, { stretch: [0.5, 0.42, 1.35] });
      a.ball(0.0042, [side * 0.042 + 0.006, -0.0135, 0.009], 0xffffff, 1, { glow: true });
    }
    return a;
  },
  moss_ears: () => {
    const a = new Carver(4143, 0.03);
    for (const side of SIDES) for (const [lean, long] of [[0.65, 0.12], [1.05, 0.085], [0.35, 0.08]] as const) {
      a.leaf(long, long * 0.42, [side * 0.05, 0, 0], [1.35, 0, side * -lean], 0xa9cc62, 0x4f7f3c, 0.2);
    }
    return a;
  },
  moss_feet: () => paws(4144, [0.052, 0.012, -0.004], { wide: 0.02, long: 0.05, pad: 0.012 }, 0x7a6844),
} satisfies Recipes;
