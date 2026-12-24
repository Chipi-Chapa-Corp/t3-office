import { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LIT, PAINTED, SIDES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "./shopJoinery.ts";
import { bicycle } from "./shopProps.ts";

const ARROWS = [[0, 0.32, 0xf3bf52], [0.32, 0, 0x8ae07a], [0, -0.32, 0x4ad0d8], [-0.32, 0, 0xf0487a]] as const;
const PAD_Y = -0.3;

export const CENTRE_PIECES = {
  carousel_horse: () => {
    const a = new Carver(730, 0.35);
    const coat = 0xf1e6d2;
    const mane = 0xc98a45;
    disc(a, 0.62, 0.1, [0, 0, 0], WALNUT, 28, 0.02);
    disc(a, 0.55, 0.05, [0, 0, 0.1], 0x8c3434, 28, 0.015);
    for (let i = 0; i < 14; i += 1) a.ball(0.026, [Math.cos((i / 14) * TAU) * 0.6, Math.sin((i / 14) * TAU) * 0.6, 0.075], 0xffdca0, 1, LIT);
    a.cylinder(0.024, 2.2, [0, 0, 0.12], BRASS, 0, 10);
    for (let i = 0; i < 16; i += 1) a.ball(0.031, [Math.cos(i * 1.1) * 0.012, Math.sin(i * 1.1) * 0.012, 1.42 + i * 0.05], BRASS, 1);
    a.lathe([[0.02, 0], [0.09, 0.05], [0.05, 0.13], [0.015, 0.2]], [0, 0, 2.28], BRASS, 12, { smooth: 60 });
    a.at([0, 0, 0.98], [0, -0.08, 0], () => {
      a.ball(0.2, [0, 0, 0], coat, 3, { stretch: [1.75, 0.82, 0.92] });
      a.ball(0.17, [0.25, 0, 0.03], coat, 2, { stretch: [1, 0.86, 1.1] });
      a.ball(0.19, [-0.24, 0, 0.02], coat, 2, { stretch: [1, 0.9, 1] });
      a.tube([[0.26, 0, 0.08], [0.4, 0, 0.26], [0.45, 0, 0.44]], 0.105, coat, 12);
      a.box([0.27, 0.125, 0.14], [0.56, 0, 0.45], coat, 0.05, { turn: [0, 0.55, 0] });
      a.ball(0.055, [0.67, 0, 0.375], 0xe3b9a4, 1);
      for (const side of SIDES) {
        a.ball(0.018, [0.55, side * 0.062, 0.5], IRON, 1);
        a.box([0.035, 0.03, 0.1], [0.44, side * 0.05, 0.59], coat, 0.01);
        a.tube([[0.27, side * 0.09, -0.06], [0.44, side * 0.1, -0.16], [0.41, side * 0.1, -0.38]], 0.042, coat, 8);
        a.tube([[-0.3, side * 0.1, -0.04], [-0.42, side * 0.1, -0.24], [-0.55, side * 0.1, -0.38]], 0.046, coat, 8);
        a.cylinder(0.055, 0.06, [0.41, side * 0.1, -0.44], BRASS, 0.01, 10);
        a.cylinder(0.055, 0.06, [-0.56, side * 0.1, -0.44], BRASS, 0.01, 10);
        a.tube([[0.52, side * 0.075, 0.4], [0.3, side * 0.14, 0.26], [0.05, side * 0.12, 0.21]], 0.011, 0x8c3434, 5);
      }
      for (let i = 0; i < 8; i += 1) a.ball(0.055, [0.41 - i * 0.032, 0, 0.6 - i * 0.055], i % 2 ? mane : blend(mane, 0, 0.15), 1, { stretch: [1.1, 0.7, 1.2] });
      a.tube([[-0.42, 0, 0.08], [-0.56, 0, 0.1], [-0.64, 0, -0.1], [-0.6, 0, -0.32]], 0.05, mane, 8);
      a.box([0.34, 0.37, 0.03], [0, 0, 0.1], 0x2f5d58, 0.01);
      a.box([0.28, 0.24, 0.07], [0.01, 0, 0.2], 0x9c2f38, 0.03);
      for (const x of SIDES) a.box([0.05, 0.22, 0.1], [0.01 + x * 0.13, 0, 0.24], 0x9c2f38, 0.02);
      for (const side of SIDES) along(5, 0.32, (x) => a.ball(0.018, [x, side * 0.185, 0.09], BRASS, 1));
    });
    return a;
  },
  mortar_island: () => {
    const a = new Carver(731, 0.35);
    disc(a, 0.62, 0.08, [0, 0, 0], IRON, 28);
    a.cylinder(0.6, 0.72, [0, 0, 0.08], WHITE, 0.01, 12, PAINTED);
    for (let i = 0; i < 12; i += 1) {
      a.at([0, 0, 0], [0, 0, ((i + 0.5) / 12) * TAU], () => {
        for (const z of [0.25, 0.47, 0.67]) {
          a.box([0.24, 0.02, 0.17], [0, -0.588, z], WHITE, 0, PAINTED);
          a.ball(0.014, [0, -0.606, z], BRASS, 1);
        }
      });
    }
    disc(a, 0.68, 0.05, [0, 0, 0.8], CREAM, 28, 0.015);
    a.lathe([[0.17, 0], [0.18, 0.035], [0.09, 0.08], [0.1, 0.12], [0.25, 0.26], [0.29, 0.46], [0.32, 0.5], [0.29, 0.52], [0.25, 0.46], [0.18, 0.3], [0, 0.26]], [0, 0, 0.85], BRASS, 24, { smooth: 50 });
    a.at([0.08, 0, 1.18], [0, 0.42, 0], () => a.good("pestle", () => a.lathe([[0.02, 0], [0.065, 0.04], [0.04, 0.14], [0.03, 0.4], [0.055, 0.5], [0.02, 0.55]], [0, 0, -0.04], BRASS, 12, { smooth: 60 })));
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * TAU;
      const color = any(a, [0x3f7f6a, 0x8c5a2c, 0x35608c, 0xa8443a]);
      a.good("bottle", () => turned(a, [[0.05, 0], [0.05, 0.12], [0.018, 0.15], [0.018, 0.17], [0.028, 0.185], [0, 0.19]], [Math.cos(angle) * 0.53, Math.sin(angle) * 0.53, 0.85], color, 9));
    }
    return a;
  },
  repair_stand: () => {
    const a = new Carver(732, 0.35);
    disc(a, 0.64, 0.02, [0, 0, 0], 0x33383f, 28);
    for (let i = 0; i < 3; i += 1) a.at([0, 0.16, 0], [0, 0, (i / 3) * TAU], () => a.tube([[0, 0, 0.3], [0, 0.42, 0.04]], 0.02, 0xb83c38, 7));
    a.cylinder(0.028, 1.5, [0, 0.16, 0.1], 0xb83c38, 0, 10);
    a.box([0.07, 0.2, 0.07], [0, 0.09, 1.38], IRON, 0.015);
    a.at([0, 0, 0.55], [0, 0, 0], () => bicycle(a, 0xc25a46));
    a.at([0.62, 0.3, 0], [0, 0, 0.35], () => {
      a.box([0.34, 0.26, 0.5], [0, 0, 0.35], 0x2f5f8f, 0.02);
      for (const z of [0.2, 0.34, 0.48]) a.box([0.28, 0.012, 0.03], [0, -0.135, z], STEEL, 0.004);
      a.box([0.38, 0.3, 0.03], [0, 0, 0.62], IRON, 0.01);
      a.good("tool", () => a.box([0.05, 0.2, 0.02], [-0.08, 0, 0.645], STEEL, 0, { turn: [0, 0, 0.4] }), [0, 0, 0.4]);
      a.good("oil_can", () => a.cylinder(0.035, 0.12, [0.1, 0.03, 0.635], 0xd9a441, 0.005, 9));
      for (const x of SIDES) for (const y of SIDES) a.cylinder(0.04, 0.03, [x * 0.13, y * 0.09, 0.05], IRON, 0, 9, { turn: [0, UP, 0] });
    });
    return a;
  },
  dance_machine: () => {
    const a = new Carver(733, 0.25);
    a.box([1.3, 1.1, 0.02], [0, -0.1, 0.01], 0x2b2946, 0.005);
    a.box([0.98, 0.98, 0.02], [0, PAD_Y, 0.025], STEEL, 0.005);
    for (const [x, y, color] of ARROWS) {
      a.box([0.29, 0.29, 0.012], [x, PAD_Y + y, 0.037], 0x3a2f78, 0.003);
      a.at([x, PAD_Y + y, 0.044], [0, 0, -Math.atan2(x, y)], () => {
        a.box([0.05, 0.13, 0.006], [0, -0.03, 0], color, 0, LIT);
        for (const side of SIDES) a.box([0.045, 0.13, 0.006], [side * 0.035, 0.045, 0], color, 0, { turn: [0, 0, side * 0.785], glow: true });
      });
    }
    a.box([0.27, 0.27, 0.012], [0, PAD_Y, 0.037], IRON, 0.003);
    for (const side of SIDES) {
      a.box([0.24, 0.4, 1.4], [side * 0.46, 0.58, 0.7], 0x6a4fb0, 0.03);
      for (const z of [0.42, 0.98]) {
        a.cylinder(0.095, 0.02, [side * 0.46, 0.375, z], IRON, 0, 18, { turn: [UP, 0, 0] });
        a.cylinder(0.035, 0.03, [side * 0.46, 0.37, z], 0xf0487a, 0, 12, { turn: [UP, 0, 0], glow: true });
      }
      a.box([0.035, 0.03, 1.36], [side * 0.6, 0.37, 0.7], side > 0 ? 0xf0487a : 0x4ad0d8, 0, LIT);
    }
    a.box([0.7, 0.36, 1.4], [0, 0.6, 0.7], 0x2b2946, 0.02);
    a.box([1.1, 0.34, 0.7], [0, 0.6, 1.74], 0xc2486a, 0.04);
    a.box([0.98, 0.02, 0.6], [0, 0.425, 1.77], IRON);
    a.box([1.16, 0.2, 0.18], [0, 0.6, 2.19], 0x4ad0d8, 0.03, LIT);
    return a;
  },
  moon_cat_cabinet: () => {
    const a = new Carver(734, 0.3);
    const night = 0x27306b;
    const gold = 0xf3bf52;
    a.box([0.72, 0.6, 0.1], [0, 0.04, 0.05], IRON, 0.015);
    a.box([0.66, 0.56, 0.86], [0, 0.04, 0.5], night, 0.02);
    a.box([0.66, 0.34, 0.8], [0, 0.17, 1.32], night, 0.02);
    a.box([0.68, 0.03, 0.66], [0, -0.112, 1.375], 0x10122a, 0, { turn: [-0.2, 0, 0] });
    for (const side of SIDES) {
      a.box([0.04, 0.66, 0.92], [side * 0.35, 0.02, 0.5], gold, 0.012);
      a.box([0.04, 0.5, 0.94], [side * 0.35, 0.1, 1.4], gold, 0.012);
      a.cylinder(0.17, 0.012, [side * 0.37, 0.12, 1.36], 0xfff1cc, 0, 24, { turn: [0, side * UP, 0] });
      a.cylinder(0.035, 0.016, [side * 0.37, 0.18, 1.42], 0xecd9a6, 0, 12, { turn: [0, side * UP, 0] });
      a.cylinder(0.05, 0.016, [side * 0.37, 0.05, 1.3], 0xecd9a6, 0, 12, { turn: [0, side * UP, 0] });
      for (const [y, z] of [[-0.12, 0.72], [0.16, 0.42], [-0.04, 0.24], [0.2, 0.8]] as const) a.box([0.012, 0.035, 0.035], [side * 0.372, y, z], 0xfff1cc, 0, { turn: [UP / 2, 0, 0] });
    }
    a.at([0, -0.27, 0.96], [0.16, 0, 0], () => {
      a.box([0.7, 0.3, 0.07], [0, 0, 0], 0x3a2f78, 0.02);
      a.cylinder(0.04, 0.012, [-0.17, 0, 0.034], IRON, 0.003, 14);
      a.cylinder(0.009, 0.09, [-0.17, 0, 0.04], STEEL, 0, 7);
      a.ball(0.03, [-0.17, 0, 0.14], 0xe2574c, 2);
      a.cylinder(0.062, 0.02, [0.17, 0, 0.034], IRON, 0.004, 20);
      a.cylinder(0.05, 0.03, [0.17, 0, 0.045], gold, 0.01, 20, LIT);
    });
    a.box([0.72, 0.3, 0.24], [0, 0.08, 1.83], 0xfff1cc, 0.03, LIT);
    a.box([0.74, 0.32, 0.03], [0, 0.08, 1.7], gold, 0.01);
    a.box([0.74, 0.32, 0.03], [0, 0.08, 1.96], gold, 0.01);
    a.at([-0.2, -0.074, 1.735], [0, 0, 0], () => {
      a.ball(0.05, [0, 0, 0.05], 0x10122a, 2, { stretch: [1, 0.25, 1.15] });
      a.ball(0.036, [0.01, 0, 0.128], 0x10122a, 2, { stretch: [1, 0.3, 1] });
      for (const side of SIDES) a.box([0.022, 0.014, 0.03], [0.01 + side * 0.022, 0, 0.162], 0x10122a, 0, { turn: [0, side * 0.35, 0] });
      a.tube([[-0.04, 0, 0.02], [-0.085, 0, 0.03], [-0.1, 0, 0.08], [-0.08, 0, 0.12]], 0.01, 0x10122a, 6);
    });
    a.cylinder(0.075, 0.012, [0.2, -0.07, 1.83], gold, 0, 24, { turn: [UP, 0, 0] });
    for (const x of [-0.06, 0.03, 0.1]) a.box([0.03, 0.012, 0.03], [x, -0.074, 1.8 + x * 0.5], gold, 0, { turn: [0, UP / 2, 0] });
    for (const x of [-0.12, 0.12]) a.box([0.13, 0.02, 0.17], [x, -0.245, 0.5], IRON, 0.01);
    for (const x of [-0.12, 0.12]) a.box([0.012, 0.01, 0.05], [x, -0.258, 0.53], gold, 0, LIT);
    return a;
  },
  claw_machine: () => {
    const a = new Carver(366, 0.25);
    const [teal, pink] = [0x2f9a9a, 0xf0a8c8];
    a.box([0.84, 0.74, 0.7], [0, 0, 0.35], teal, 0.03);
    a.box([0.84, 0.74, 0.2], [0, 0, 1.73], teal, 0.03);
    a.box([0.62, 0.03, 0.12], [0, -0.375, 1.73], 0xffe08a, 0.01, LIT);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, 0.95], [x * 0.39, y * 0.34, 1.15], STEEL);
    a.box([0.76, 0.02, 0.92], [0, 0.34, 1.15], pink);
    for (const [x, z, color] of [[-0.2, 1.35, 0xf3bf52], [0.16, 1.44, 0xffffff], [0.05, 1.2, 0x4ad0d8], [-0.28, 1.12, 0xffffff], [0.29, 1.18, 0xf3bf52]] as const) a.box([0.045, 0.006, 0.045], [x, 0.328, z], color, 0, { turn: [0, UP / 2, 0], glow: true });
    a.box([0.76, 0.66, 0.02], [0, 0, 0.715], 0x5b4a8c, 0.004);
    a.box([0.2, 0.2, 0.006], [-0.26, -0.2, 0.728], IRON);
    for (const [x, y, w, d] of [[-0.155, -0.2, 0.012, 0.22], [-0.26, -0.095, 0.22, 0.012]] as const) a.box([w, d, 0.13], [x, y, 0.785], 0xfff1cc, 0.003);
    a.box([0.26, 0.02, 0.24], [-0.24, -0.372, 0.36], IRON, 0.01);
    a.box([0.2, 0.012, 0.03], [-0.24, -0.384, 0.46], 0xffe08a, 0, LIT);
    a.at([0.16, -0.41, 0.74], [0.2, 0, 0], () => {
      a.box([0.42, 0.18, 0.06], [0, 0, 0], 0xfff1cc, 0.015);
      a.cylinder(0.009, 0.09, [-0.1, 0, 0.03], STEEL, 0, 7);
      a.ball(0.028, [-0.1, 0, 0.13], 0xe2574c, 1);
      a.cylinder(0.045, 0.025, [0.1, 0, 0.03], 0xf0487a, 0.008, 12, LIT);
    });
    for (const x of SIDES) a.box([0.03, 0.6, 0.03], [x * 0.35, 0, 1.6], STEEL);
    return a;
  },
  claw_carriage: () => {
    const a = new Carver(735, 0);
    a.box([0.12, 0.1, 0.045], [0, 0, 0.02], STEEL, 0.01);
    a.cylinder(0.028, 0.03, [0, 0, -0.03], IRON, 0.005, 12);
    return a;
  },
  claw_cable: () => {
    const a = new Carver(736, 0);
    a.box([0.006, 0.006, 1], [0, 0, 0.5], IRON);
    return a;
  },
  claw_open: () => carveClaw(0.075),
  claw_shut: () => carveClaw(0.045),
} satisfies Readonly<Record<string, () => Carver>>;

function carveClaw(spread: number): Carver {
  const a = new Carver(737, 0);
  a.cylinder(0.034, 0.03, [0, 0, -0.03], STEEL, 0.008, 10);
  a.ball(0.024, [0, 0, -0.035], 0xf0487a, 1);
  for (let k = 0; k < 3; k += 1) {
    const angle = (k / 3) * TAU + UP;
    const at = (out: number, z: number): Vec => [Math.cos(angle) * out, Math.sin(angle) * out, z];
    a.tube([at(0.02, -0.04), at(spread + 0.012, -0.075), at(spread + 0.006, -0.13), at(spread * 0.55, -0.17)], 0.0075, STEEL, 6);
  }
  return a;
}
