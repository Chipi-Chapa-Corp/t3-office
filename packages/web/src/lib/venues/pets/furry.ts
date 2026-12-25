import { Carver } from "../../world/carver.ts";
import { along, blend, cross, LACQUER_CODE, unit, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { fade, type Tone } from "./coat.ts";
import { BARE, eyes, limb, lobe, type Lock, locks, pelt, speckle } from "./pelt.ts";

const NOSE = 0xe79a94;
const INNER = 0xf0b8a8;
const CREAM = 0xfaf1e2;
const TOE = 0xf0b9a6;
const GINGER = 0xb96a35;
const TREACLE = 0x43322b;
const HONEY = 0xe3ac68;

const biscuit: Tone = ([x, y, z]) => (Math.abs(y + 0.045) < 0.034 + Math.sin(x * 60) * 0.006 || z < -0.045 ? CREAM : GINGER);
const pip: Tone = (point) => {
  const patch = speckle(point, 0.06, 3);
  return patch > 0.2 ? TREACLE : patch < -0.18 ? CREAM : 0xc77a3e;
};

const PIG = [lobe([0, -0.058, 0.004], [0.08, 0.088, 0.082]), lobe([0, 0.05, 0], [0.092, 0.105, 0.09], 0.04), lobe([0, -0.004, 0.02], [0.08, 0.12, 0.074], 0.04), ...SIDES.map((side) => lobe([side * 0.054, 0.068, -0.03], [0.042, 0.062, 0.05], 0.03)), ...SIDES.map((side) => lobe([side * 0.05, -0.07, -0.036], [0.03, 0.04, 0.042], 0.03))];
const SKIRTED = [...PIG, ...SIDES.map((side) => lobe([side * 0.046, 0.004, -0.04], [0.07, 0.145, 0.052], 0.05))];
const PIG_HEAD = [lobe([0, 0.0, 0.006], [0.058, 0.06, 0.058]), lobe([0, -0.055, -0.004], [0.04, 0.052, 0.042], 0.035), lobe([0, -0.088, -0.012], [0.03, 0.026, 0.026], 0.02), ...SIDES.map((side) => lobe([side * 0.024, -0.05, -0.026], [0.03, 0.038, 0.026], 0.02))];

function pigBody(a: Carver, tone: Tone): void {
  pelt(a, PIG, { from: [0, -0.15, 0], to: [0, 0.16, 0], girth: 0.12, rows: 16, columns: 20 }, tone);
}

function pigHead(tone: Tone): Carver {
  const a = new Carver(4102, 0.04);
  pelt(a, PIG_HEAD, { from: [0, -0.118, -0.008], to: [0, 0.062, 0.004], girth: 0.07, rows: 14, columns: 16 }, tone);
  return a;
}

const rosette = ([x, y]: readonly [number, number], count: number, long: number, wide: number, tones: readonly number[]): Lock[] => Array.from({ length: count }, (_, i) => {
  const turn = (i / count) * TAU;
  const [across, ahead] = [Math.sin(turn), Math.cos(turn)];
  const at = (share: number): Vec => [x + across * long * share, y + ahead * long * share, 0.09];
  return { near: at(0.14), flow: [across, ahead, -0.12], long, wide, tone: tones[i % tones.length]! };
});

const pigEars = (): Carver => {
  const a = new Carver(4107, 0.02);
  for (const side of SIDES) a.at([side * 0.05, 0.004, 0.002], [0.4, side * 0.95, side * 0.4], () => {
    a.ball(0.03, [side * 0.006, 0, -0.004], 0xffffff, 2, { stretch: [0.94, 0.15, 0.84], paint: true });
    a.ball(0.0245, [side * 0.006, -0.0042, -0.005], INNER, 2, { stretch: [0.92, 0.13, 0.84] });
    for (const curl of [-0.4, 0, 0.4]) a.tube([[curl * 0.02, -0.0065, -0.013], [curl * 0.034, -0.0088, 0.012]], 0.001, CREAM, 3);
  });
  return a;
};

const headOf = (tone: Tone): Tone => ([x, y, z], out) => (Math.abs(x) < 0.011 + Math.max(0, -y - 0.03) * 0.3 || y < -0.092 ? CREAM : tone([x, y + 0.2, z + 0.06], out));

const HAIR = [HONEY, 0xd7a05a, 0xebbd80, 0xdca760] as const;
const PARTING = 0.09;
const PITCH = 0.034;

function longHair(isGroomed: boolean): Carver {
  const a = new Carver(4104, 0.05);
  const strandAt = ([, y, z]: Vec): number => {
    const fall = PARTING - z;
    return (y * (1 + fall * 1.2) + Math.sin(fall * (isGroomed ? 34 : 62) + y * (isGroomed ? 5 : 26)) * (isGroomed ? 0.004 : 0.011)) / PITCH + 40;
  };
  const crownAt = (point: Vec): number => Math.abs(Math.sin(strandAt(point) * Math.PI));
  const lay = isGroomed ? 0.0042 : 0.0062;
  pelt(a, SKIRTED, { from: [0, -0.16, -0.01], to: [0, 0.17, -0.01], girth: 0.125, rows: 40, columns: 18, coat: "soft", liftAt: (point) => crownAt(point) ** 0.7 * lay }, (point) => fade(0xa9743a, HAIR[(Math.floor(strandAt(point)) * 3 + (point[0] > 0 ? 1 : 0)) % HAIR.length]!, crownAt(point), -0.1, 0.5));
  if (!isGroomed) locks(a, SKIRTED, Array.from({ length: 12 }, (_, i): Lock => ({ near: [(a.random() - 0.5) * 0.16, -0.11 + i * 0.022, 0.1], flow: [a.random() - 0.5, a.random() - 0.3, 0.1], long: 0.05 + a.random() * 0.03, wide: 0.0075, loose: 0.0013, tone: HAIR[i % HAIR.length]! })));
  return a;
}

function paws(seed: number, [x, y, z]: Vec, { wide, long, pad }: { readonly wide: number; readonly long: number; readonly pad: number }, color: number, sock = Infinity): Carver {
  const a = new Carver(seed, 0.02);
  for (const side of SIDES) {
    pelt(a, [limb([side * x, y, z + 0.012], [side * x, y - long * 0.3, -pad * 1.9 + z], wide * 1.12, wide * 0.72)], { from: [side * x, y + 0.004, z + 0.012 + wide], to: [side * x, y - long * 0.34, z - pad * 1.9 - wide * 0.6], girth: wide * 1.1, rows: 7, columns: 9, coat: "soft", isBareAt: (point) => point[2] < sock }, (point) => (point[2] < sock ? color : 0xffffff));
    a.ball(wide, [side * x, y - long * 0.5, z - pad * 2], color, 2, { stretch: [0.95, long / wide * 0.62, 0.7] });
    for (const toe of [-0.55, 0, 0.55]) {
      const at: Vec = [side * x + toe * wide, y - long * 0.98, z - pad * 2.15];
      a.ball(wide * 0.36, at, color, 1, { stretch: [0.9, 1.3, 0.85] });
      a.tube([[at[0], at[1] - wide * 0.3, at[2]], [at[0], at[1] - wide * 0.72, at[2] - wide * 0.16]], wide * 0.09, 0x6a5348, 3);
    }
  }
  return a;
}

const fur = (point: Vec, color: number): number => fade(color, 0xfff0dc, speckle(point, 0.011, 9), -1, 5);
const thistle: Tone = (point) => fur(point, fade(CREAM, fade(0x9d7c5e, 0x6f543e, point[2], 0.02, 0.125), point[2], -0.062, -0.028));
const SPOTS = [[0.08, 0.09, 0.066, 0.028], [0.092, 0.026, 0.056, 0.0225], [0.105, 0.075, 0.004, 0.03], [0.1, 0.012, -0.004, 0.02], [0.072, -0.046, 0.066, 0.0185], [0.064, -0.082, 0.028, 0.02]] as const;
const dot: Tone = ([x, y, z], out) => ((Math.abs(x) < 0.013 + Math.sin(y * 70) * 0.004 && out[2] > 0.2 && y > -0.12) || SPOTS.some(([sx, sy, sz, size]) => Math.hypot(Math.abs(x) - sx, y - sy - Math.sign(x) * 0.012, z - sz) < size) ? 0x2f2a30 : 0xfbf7ef);
const button: Tone = (point) => fur(point, fade(CREAM, fade(0x86808a, 0x5b5662, point[2], 0.02, 0.12), Math.min(point[1] + 0.135, point[2] + 0.05), -0.012, 0.012));

const RABBIT = [lobe([0, 0.03, 0.03], [0.09, 0.115, 0.1]), lobe([0, -0.085, 0.048], [0.066, 0.085, 0.078], 0.05), lobe([0, -0.135, 0.085], [0.045, 0.045, 0.05], 0.04), ...SIDES.map((side) => limb([side * 0.026, -0.128, 0.062], [side * 0.031, -0.15, -0.012], 0.036, 0.021, 0.035)), ...SIDES.map((side) => lobe([side * 0.066, 0.04, 0.0], [0.042, 0.082, 0.07], 0.022)), ...SIDES.map((side) => lobe([side * 0.034, -0.12, 0.018], [0.03, 0.036, 0.05], 0.025))];

function rabbitBody(tone: Tone, coat: "soft" | "cut" = "soft"): Carver {
  const a = new Carver(4111, 0.06);
  pelt(a, RABBIT, { from: [0, -0.18, 0.06], to: [0, 0.15, 0.02], girth: 0.13, rows: 18, columns: 20, coat }, tone);
  locks(a, RABBIT, Array.from({ length: 9 }, (_, i): Lock => {
    const across = ((i % 5) - (i < 5 ? 2 : 1.5)) * 0.017;
    return { near: [across, -0.19, i < 5 ? 0.088 : 0.066], flow: [across * 9, 0, -1], long: 0.05, wide: 0.0125, loose: 0.0013, tone: i % 2 ? CREAM : 0xffffff };
  }));
  for (let i = 0; i < 3; i += 1) a.ball(0.029, [Math.sin(i * 2.1) * 0.012, 0.15 + i * 0.004, 0.036 + Math.cos(i * 2.1) * 0.013], i ? 0xffffff : CREAM, 2, { rough: 0.12 });
  return a;
}

const aroundEye = ([x, y, z]: Vec): number => Math.hypot(Math.abs(x) - 0.052, y + 0.036, z - 0.038);
const DOT_FACE: Tone = (point) => (aroundEye(point) < 0.024 || (point[1] < -0.085 && Math.abs(point[0]) < 0.026) || (point[1] > 0.02 && point[2] > 0.05) ? 0x2f2a30 : 0xfbf7ef);
const THISTLE_FACE: Tone = (point) => fur(point, fade(CREAM, fade(0x9d7c5e, 0x6f543e, point[2], 0.02, 0.08), Math.min(point[1] + 0.082, point[2] + 0.014, aroundEye(point) - 0.0215), -0.008, 0.008));
const BUTTON_FACE: Tone = (point) => fur(point, fade(CREAM, fade(0x86808a, 0x5b5662, point[2], 0.02, 0.08), Math.min(Math.abs(point[0]) - 0.011, point[1] + 0.09, point[2] + 0.022), -0.006, 0.006));

function rabbitHead(tone: Tone, coat: "soft" | "cut" = "soft"): Carver {
  const a = new Carver(4112, 0.04);
  pelt(a, [lobe([0, 0.002, 0.026], [0.054, 0.062, 0.058]), lobe([0, -0.058, 0.012], [0.036, 0.05, 0.038], 0.035), ...SIDES.map((side) => lobe([side * 0.027, -0.034, 0.002], [0.034, 0.046, 0.034], 0.02)), ...SIDES.map((side) => lobe([side * 0.0125, -0.094, 0.003], [0.0165, 0.017, 0.0145], 0.008))], { from: [0, -0.116, 0.008], to: [0, 0.064, 0.026], girth: 0.07, rows: 17, columns: 18, coat }, tone);
  return a;
}

interface Ear {
  readonly path: readonly [Vec, Vec, Vec];
  readonly across: Vec;
  readonly full: number;
}

const UPRIGHT: Ear = { path: [[0, 0, -0.008], [0.004, 0.02, 0.092], [0.028, 0.05, 0.176]], across: [1, -0.3, 0], full: 1 };
const LOP: Ear = { path: [[-0.002, -0.012, 0], [0.088, -0.014, 0.07], [0.058, -0.038, -0.122]], across: [-0.3, 1, 0.1], full: 1.7 };
const ASKEW: Vec = [0.4, 0.55, -0.35];
const [EAR_ROWS, EAR_FRONT, EAR_BACK] = [11, 7, 5];

function ear({ path: [root, bow, tip], across, full }: Ear, side: -1 | 1, fur: number, dark: number): Carver {
  const a = new Carver(4113, 0.04);
  const askew = (point: Vec, by: number): Vec => along(point, ASKEW, side < 0 ? by : 0);
  const spineAt = (up: number): Vec => along(along(along([0, 0, 0], root, (1 - up) ** 2), askew(bow, 0.016), 2 * up * (1 - up)), askew(tip, 0.04), up ** 2);
  const rings = Array.from({ length: EAR_ROWS }, (_, row) => {
    const up = row / (EAR_ROWS - 1);
    const hollow = unit(cross(across, along(spineAt(Math.min(1, up + 0.05)), spineAt(Math.max(0, up - 0.05)), -1)));
    const wide = 0.033 * Math.sin(Math.PI * (0.18 + up ** full * 0.8)) ** 0.65;
    const spotAt = (share: number, deep: number): Vec => {
      const [x, y, z] = along(along(spineAt(up), unit(across), share * wide), hollow, (share * share * 0.66 + deep) * wide);
      return [side * x, y, z];
    };
    const end = fade(fur, dark, up, 0.55, 1);
    return [
      ...Array.from({ length: EAR_FRONT }, (__, i) => (i / (EAR_FRONT - 1)) * 2 - 1).map((share) => ({ point: spotAt(share * 0.93, 0.06), dye: fade(fade(0xe59c8c, INNER, up, 0, 0.5), end, Math.max(Math.abs(share), up), 0.5, 0.97) })),
      ...Array.from({ length: EAR_BACK }, (__, i) => 1 - (i / (EAR_BACK - 1)) * 2).map((share) => ({ point: spotAt(share, -0.1 - (1 - share * share) * 0.2), dye: end })),
    ];
  });
  const around = EAR_FRONT + EAR_BACK;
  const patches = Array.from({ length: (EAR_ROWS - 1) * around }, (_, i) => {
    const next = i % around === around - 1 ? i + 1 - around : i + 1;
    return { corners: [i, next, next + around, i + around], skin: BARE };
  });
  const [x, y, z] = spineAt(0.5);
  a.patchwork(rings.flat().map(({ point }) => point), patches, [side * x, y, z], 100, rings.flat().map(({ dye }) => dye));
  return a;
}

const HAMSTER = [
  lobe([0, 0.024, -0.002], [0.05, 0.05, 0.047]),
  lobe([0, -0.014, 0], [0.045, 0.05, 0.045], 0.03),
  lobe([0, -0.054, 0.01], [0.0385, 0.04, 0.0365], 0.035),
  lobe([0, -0.094, 0.002], [0.0155, 0.018, 0.0145], 0.024),
  ...SIDES.map((side) => lobe([side * 0.0265, -0.07, -0.007], [0.0235, 0.026, 0.0215], 0.018)),
  ...SIDES.map((side) => lobe([side * 0.027, 0.034, -0.02], [0.022, 0.03, 0.024], 0.015)),
];

const hamsterTone: Tone = (point) => {
  const [x, y, z] = point;
  const back = fade(0x8a5228, fade(0xeaa661, 0xd9843c, z, -0.01, 0.045), Math.max(Math.abs(x), (-0.036 - y) * 0.6), 0.002, 0.0125);
  const cheek = Math.hypot(Math.abs(x) - 0.045, (y + 0.046) * 0.5, z - 0.006);
  return fade(CREAM, fur(point, fade(0x6b4326, back, cheek, 0.004, 0.012)), Math.min(z + 0.022, (y + 0.094) * 0.8 + Math.max(0, z - 0.004) * 0.7), -0.005, 0.006);
};

const SCUTES: readonly Vec[] = [
  ...[-0.1, -0.034, 0.034, 0.1].map((y): Vec => [0, y, 0.2]),
  ...SIDES.flatMap((side) => [-0.085, -0.028, 0.03, 0.088].map((y): Vec => [side * 0.095, y, 0.09])),
  ...Array.from({ length: 18 }, (_, i): Vec => [Math.sin((i / 18) * TAU) * 0.18, Math.cos((i / 18) * TAU) * 0.2, -0.02]),
];

function scuteMargin([x, y, z]: Vec): number {
  const [first, second] = SCUTES.map(([sx, sy, sz]) => Math.hypot(x - sx, y - sy, (z - sz) * 0.8)).toSorted((one, other) => one - other);
  return second! - first!;
}

const RESTS = 0.05;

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
    locks(a, PIG_HEAD, rosette([0, 0.012], 10, 0.054, 0.0155, HAIR));
    return a;
  },
  pig_pip_head: () => {
    const a = pigHead(headOf((point) => (point[0] > 0 ? TREACLE : 0xc77a3e)));
    locks(a, PIG_HEAD, rosette([0, 0.004], 9, 0.044, 0.0135, [CREAM, 0xfff8ec, 0xf3e6d2]));
    return a;
  },
  pig_ears: pigEars,
  pig_eyes: () => {
    const a = new Carver(4108, 0);
    eyes(a, 0.0125, [0.045, 0, 0]);
    return a;
  },
  pig_snout: () => {
    const a = new Carver(4109, 0);
    a.ball(0.0095, [0, -0.114, -0.004], NOSE, 2, { stretch: [1.35, 0.6, 0.85], code: LACQUER_CODE });
    for (const side of SIDES) {
      a.ball(0.0024, [side * 0.0052, -0.1192, -0.0035], 0x9a5450, 1, { stretch: [0.8, 0.6, 1.2] });
      a.box([0.005, 0.003, 0.009], [side * 0.003, -0.107, -0.031], CREAM, 0.001);
      for (let i = 0; i < 3; i += 1) a.tube([[side * 0.022, -0.1, -0.012 + i * 0.005], [side * 0.074, -0.1, -0.022 + i * 0.016]], 0.0006, 0xffffff, 3);
    }
    return a;
  },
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
  rabbit_dot: () => rabbitBody(dot, "cut"),
  rabbit_button: () => rabbitBody(button),
  rabbit_thistle_head: () => rabbitHead(THISTLE_FACE),
  rabbit_dot_head: () => rabbitHead(DOT_FACE, "cut"),
  rabbit_button_head: () => rabbitHead(BUTTON_FACE),
  rabbit_thistle_left: () => ear(UPRIGHT, -1, 0x9d7c5e, 0x57412f),
  rabbit_thistle_right: () => ear(UPRIGHT, 1, 0x9d7c5e, 0x57412f),
  rabbit_dot_left: () => ear(UPRIGHT, -1, 0x3a343c, 0x232026),
  rabbit_dot_right: () => ear(UPRIGHT, 1, 0x3a343c, 0x232026),
  rabbit_button_left: () => ear(LOP, -1, 0x827b86, 0x57515e),
  rabbit_button_right: () => ear(LOP, 1, 0x827b86, 0x57515e),
  rabbit_eyes: () => {
    const a = new Carver(4118, 0);
    eyes(a, 0.0142, [0.0485, 0, 0]);
    return a;
  },
  rabbit_snout: () => {
    const a = new Carver(4119, 0);
    a.ball(0.0078, [0, -0.1105, 0.0145], NOSE, 2, { stretch: [1.35, 0.62, 0.8], code: LACQUER_CODE });
    a.tube([[0, -0.1125, 0.009], [0, -0.111, 0.0005]], 0.0011, 0x9a5450, 3);
    for (const side of SIDES) for (let i = 0; i < 4; i += 1) a.tube([[side * 0.02, -0.1, 0.001 + i * 0.002], [side * 0.086, -0.098, i * 0.014 - 0.02]], 0.0006, 0xffffff, 3);
    return a;
  },
  rabbit_fore: () => paws(4115, [0.031, -0.002, 0], { wide: 0.0165, long: 0.036, pad: 0.036 }, CREAM, -0.036),
  rabbit_hind: () => paws(4116, [0.07, 0.02, -0.004], { wide: 0.022, long: 0.082, pad: 0.018 }, CREAM),
  hamster: () => {
    const a = new Carver(4121, 0.03);
    pelt(a, HAMSTER, { from: [0, -0.114, 0.002], to: [0, 0.076, 0], girth: 0.056, rows: 30, columns: 20, coat: "soft" }, hamsterTone);
    a.ball(0.0065, [0, 0.076, -0.008], INNER, 1);
    a.ball(0.0052, [0, -0.112, 0.006], NOSE, 2, { stretch: [1.25, 0.7, 0.85], code: LACQUER_CODE });
    for (const side of SIDES) {
      a.box([0.0028, 0.002, 0.005], [side * 0.0016, -0.1085, -0.0075], 0xfff2c8, 0.0006);
      for (let i = 0; i < 4; i += 1) a.tube([[side * 0.01, -0.106, 0.002 + i * 0.002], [side * 0.05, -0.108, i * 0.009 - 0.01]], 0.0005, 0xffffff, 3);
    }
    return a;
  },
  hamster_ears: () => {
    const a = new Carver(4122, 0.02);
    for (const side of SIDES) a.at([side * 0.027, 0.002, 0], [0.35, side * 0.5, side * 0.3], () => {
      a.ball(0.0165, [0, 0, 0], 0xb8743c, 2, { stretch: [0.9, 0.26, 1] });
      a.ball(0.013, [0, -0.003, 0], INNER, 2, { stretch: [0.9, 0.2, 1] });
    });
    return a;
  },
  hamster_eyes: () => {
    const a = new Carver(4124, 0);
    eyes(a, 0.0095, [0.0275, 0, 0]);
    return a;
  },
  hamster_paws: () => {
    const a = new Carver(4125, 0.01);
    for (const side of SIDES) {
      a.tube([[side * 0.026, 0.006, 0.004], [side * 0.022, -0.016, -0.003], [side * 0.0095, -0.03, 0.008]], 0.0066, 0xf6e2c8, 6, { smooth: 80 });
      for (const toe of [-1, 0, 1]) a.tube([[side * 0.0095, -0.031 + toe * 0.0035, 0.0095], [side * 0.0045, -0.033 + toe * 0.0045, 0.0145]], 0.0024, TOE, 5, { smooth: 80 });
    }
    a.at([0, -0.032, 0.013], [0.5, 0, 0], () => {
      a.ball(0.0074, [0, 0, 0], 0x2f2a28, 2, { stretch: [0.85, 0.5, 1.5] });
      for (const x of [-0.6, 0, 0.6]) a.tube([[x * 0.0035, -0.0032, -0.009], [x * 0.0062, -0.0042, 0], [x * 0.0035, -0.0032, 0.009]], 0.0007, 0xf4ead2, 3);
    });
    return a;
  },
  hamster_feet: () => {
    const a = new Carver(4123, 0.01);
    for (const side of SIDES) {
      a.ball(0.0115, [side * 0.03, 0.026, -0.008], TOE, 2, { stretch: [0.9, 1.6, 0.6] });
      for (const toe of [-0.7, 0, 0.7]) a.ball(0.0036, [side * 0.03 + toe * 0.0095, 0.0085, -0.0115], TOE, 1, { stretch: [0.8, 1.7, 0.8] });
    }
    return a;
  },
  tortoise: () => {
    const a = new Carver(4131, 0.08);
    pelt(a, [lobe([0, 0, 0], [0.128, 0.155, 0.112]), lobe([0, 0, -0.022], [0.142, 0.17, 0.034], 0.02)], { from: [0, -0.18, -0.01], to: [0, 0.18, -0.01], girth: 0.16, rows: 32, columns: 38, coat: "soft", liftAt: (point) => (point[2] > -0.03 ? Math.min(0.006, scuteMargin(point) * 0.42) - 0.003 : 0) }, (point) => {
      if (point[2] < -0.034) return 0xd8c284;
      const margin = scuteMargin(point);
      return fade(0x3a2d1f, fade(0x86692f, 0xdcb85c, margin, 0.026, 0.05), margin, 0.007, 0.017);
    });
    a.ball(0.013, [0, 0.172, -0.034], 0x7d8a4e, 2, { stretch: [0.7, 1.5, 0.7] });
    return a;
  },
  tortoise_head: () => {
    const a = new Carver(4132, 0.03);
    pelt(a, [limb([0, 0.05, -0.014], [0, -0.026, 0.014], 0.022, 0.019), lobe([0, -0.048, 0.022], [0.027, 0.034, 0.024], 0.016), lobe([0, -0.074, 0.016], [0.018, 0.016, 0.015], 0.012)], { from: [0, 0.07, -0.02], to: [0, -0.092, 0.018], girth: 0.034, rows: 18, columns: 16, coat: "soft" }, (point) => fade(0x5d5f3a, fade(fade(0xb9ba84, 0x8d9a5a, point[2], 0.0, 0.014), 0x5f6a3c, speckle(point, 0.0085, 2), 0.05, 0.4), point[1], -0.086, -0.076));
    for (const side of SIDES) a.ball(0.0016, [side * 0.004, -0.0905, 0.021], 0x2b2a1c, 1);
    a.tube([[-0.0145, -0.071, 0.01], [0, -0.0895, 0.0105], [0.0145, -0.071, 0.01]], 0.0008, 0x4a4a2c, 4);
    return a;
  },
  tortoise_eyes: () => {
    const a = new Carver(4134, 0);
    eyes(a, 0.0064, [0.0225, 0, 0], { iris: 0x4a3416, rim: 0x5d6638 });
    return a;
  },
  tortoise_feet: () => {
    const a = new Carver(4133, 0.03);
    for (const side of SIDES) {
      const leg = [limb([side * 0.074, 0.006, 0.004], [side * 0.104, -0.004, -0.024], 0.03, 0.026), lobe([side * 0.108, -0.01, -0.04], [0.028, 0.032, 0.015], 0.014)];
      a.at([0, 0, 0], [0, 0, 0], () => pelt(a, leg, { from: [side * 0.092, 0, 0.034], to: [side * 0.106, -0.006, -0.056], girth: 0.036, rows: 10, columns: 14, coat: "soft" }, (point) => fade(0x95a262, 0x58633a, speckle(point, 0.0085, 8), 0, 0.4)));
      for (const toe of [-0.018, -0.006, 0.006, 0.018]) a.ball(0.0046, [side * 0.108 + toe, -0.0405 + Math.abs(toe) * 0.3, -0.045], 0xe6dcb4, 1, { stretch: [0.7, 1.5, 0.8] });
    }
    return a;
  },
  moss: () => {
    const a = new Carver(4141, 0.08);
    pelt(a, [lobe([0, 0, 0], [0.118, 0.112, 0.118]), lobe([0, -0.05, -0.045], [0.075, 0.062, 0.052], 0.04), ...SIDES.map((side) => limb([side * 0.095, -0.02, -0.03], [side * 0.1, -0.075, -0.07], 0.026, 0.02, 0.02))], { from: [0, -0.13, -0.01], to: [0, 0.13, 0.0], girth: 0.13, rows: 18, columns: 20, coat: "soft" }, (point) => fade(0xd8cda0, fade(0x7aa655, 0x4c743c, speckle(point, 0.024, 4), -0.1, 0.45), Math.max(point[1] + 0.07, point[2] - 0.012), -0.008, 0.01));
    for (let i = 0; i < 54; i += 1) {
      const [turn, high] = [i * 2.4, 1 - (i / 54) * 1.65];
      const wide = Math.sqrt(1 - Math.min(1, high * high));
      const at: Vec = [Math.sin(turn) * wide * 0.112, Math.cos(turn) * wide * 0.106, high * 0.112];
      if (at[1] < -0.06 && high < 0.62) continue;
      a.leaf(0.045 + a.random() * 0.025, 0.024, at, [high * 1.35 + (a.random() - 0.5) * 0.5, 0, -turn + (a.random() - 0.5)], blend(0x7fae52, 0xc5dc8a, a.random()), 0x466f38, RESTS);
    }
    a.ball(0.0078, [0, -0.1115, 0.002], 0x3c3226, 2, { stretch: [1.35, 0.6, 0.85], code: LACQUER_CODE });
    a.tube([[-0.024, -0.106, -0.021], [-0.01, -0.112, -0.0275], [0.01, -0.112, -0.0275], [0.024, -0.106, -0.021]], 0.0014, 0x6b5a3a, 4, { smooth: 80 });
    for (const [x, y, high, size] of [[0.05, 0.03, 0.1, 1], [0.022, 0.056, 0.094, 0.75], [-0.058, 0.045, 0.082, 0.85]] as const) {
      a.tube([[x, y, high], [x * 1.08, y, high + 0.018 * size], [x * 1.05, y, high + 0.036 * size]], 0.0046 * size, 0xf2ead0, 8, { smooth: 80 });
      a.lathe([[0.004, 0.002], [0.019, -0.002], [0.02, 0.003], [0.0165, 0.012], [0.008, 0.018], [0, 0.019]].map(([radius, up]): [number, number] => [radius! * size, up! * size]), [x * 1.05, y, high + 0.034 * size], 0x7fe6cf, 10, { smooth: 60, glow: true });
    }
    return a;
  },
  moss_eyes: () => {
    const a = new Carver(4142, 0);
    for (const side of SIDES) {
      a.ball(0.0245, [side * 0.042, 0, 0], 0xffd66b, 2, { stretch: [0.9, 0.5, 1.12], glow: true });
      a.ring(0.0205, 0.0022, [side * 0.042, -0.0065, 0], 0xf2a33a, 14, 4, [UP, 0, 0]);
      a.ball(0.0125, [side * 0.042, -0.0085, 0], 0x17151a, 2, { stretch: [0.5, 0.42, 1.35] });
      a.ball(0.0042, [side * 0.042 + 0.006, -0.0135, 0.009], 0xffffff, 1, { glow: true });
    }
    return a;
  },
  moss_ears: () => {
    const a = new Carver(4143, 0.03);
    for (const side of SIDES) for (const [lean, long] of [[0.65, 0.12], [1.05, 0.085], [0.35, 0.08]] as const) {
      a.leaf(long, long * 0.42, [side * 0.05, 0, 0], [1.35, 0, side * -lean], 0xa9cc62, 0x4f7f3c, RESTS);
    }
    return a;
  },
  moss_feet: () => paws(4144, [0.052, 0.012, -0.004], { wide: 0.02, long: 0.05, pad: 0.012 }, 0x7a6844),
} satisfies Recipes;
