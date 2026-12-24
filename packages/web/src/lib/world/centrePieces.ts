import { Carver } from "./carver.ts";
import { blend } from "./sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LIT, PAINTED, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";
import { bicycle } from "./shopProps.ts";

const ARROWS = [[0, 0.24, 0xf0487a], [0.24, 0, 0x4ad0d8], [0, -0.24, 0xf0487a], [-0.24, 0, 0x4ad0d8]] as const;

export const CENTRE_PIECES: Readonly<Record<string, () => Carver>> = {
  carousel_horse: () => {
    const a = new Carver(730, 0.35);
    const coat = 0xf1e6d2;
    const mane = 0xc98a45;
    a.cylinder(0.62, 0.1, [0, 0, 0], WALNUT, 0.02, 28);
    a.cylinder(0.55, 0.05, [0, 0, 0.1], 0x8c3434, 0.015, 28);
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
    a.cylinder(0.62, 0.08, [0, 0, 0], IRON, 0, 28);
    a.cylinder(0.6, 0.72, [0, 0, 0.08], WHITE, 0.01, 12, PAINTED);
    for (let i = 0; i < 12; i += 1) {
      a.at([0, 0, 0], [0, 0, ((i + 0.5) / 12) * TAU], () => {
        for (const z of [0.25, 0.47, 0.67]) {
          a.box([0.24, 0.02, 0.17], [0, -0.588, z], WHITE, 0.008, PAINTED);
          a.ball(0.014, [0, -0.606, z], BRASS, 0);
        }
      });
    }
    a.cylinder(0.68, 0.05, [0, 0, 0.8], CREAM, 0.015, 28);
    a.lathe([[0.17, 0], [0.18, 0.035], [0.09, 0.08], [0.1, 0.12], [0.25, 0.26], [0.29, 0.46], [0.32, 0.5], [0.29, 0.52], [0.25, 0.46], [0.18, 0.3], [0, 0.26]], [0, 0, 0.85], BRASS, 24, { smooth: 50 });
    a.at([0.08, 0, 1.18], [0, 0.42, 0], () => a.lathe([[0.02, 0], [0.065, 0.04], [0.04, 0.14], [0.03, 0.4], [0.055, 0.5], [0.02, 0.55]], [0, 0, -0.04], BRASS, 12, { smooth: 60 }));
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * TAU;
      const color = any(a, [0x3f7f6a, 0x8c5a2c, 0x35608c, 0xa8443a]);
      a.lathe([[0.045, 0], [0.05, 0.02], [0.05, 0.12], [0.018, 0.15], [0.018, 0.18], [0.028, 0.19]], [Math.cos(angle) * 0.53, Math.sin(angle) * 0.53, 0.85], color, 10, { smooth: 40 });
    }
    return a;
  },
  repair_stand: () => {
    const a = new Carver(732, 0.35);
    a.cylinder(0.64, 0.02, [0, 0, 0], 0x33383f, 0, 28);
    for (let i = 0; i < 3; i += 1) a.at([0, 0.16, 0], [0, 0, (i / 3) * TAU], () => a.tube([[0, 0, 0.3], [0, 0.42, 0.04]], 0.02, 0xb83c38, 7));
    a.cylinder(0.028, 1.5, [0, 0.16, 0.1], 0xb83c38, 0, 10);
    a.box([0.07, 0.2, 0.07], [0, 0.09, 1.38], IRON, 0.015);
    a.at([0, 0, 0.55], [0, 0, 0], () => bicycle(a, 0xc25a46));
    a.at([0.62, 0.3, 0], [0, 0, 0.35], () => {
      a.box([0.34, 0.26, 0.5], [0, 0, 0.35], 0x2f5f8f, 0.02);
      for (const z of [0.2, 0.34, 0.48]) a.box([0.28, 0.012, 0.03], [0, -0.135, z], STEEL, 0.004);
      a.box([0.38, 0.3, 0.03], [0, 0, 0.62], IRON, 0.01);
      a.box([0.05, 0.2, 0.02], [-0.08, 0, 0.645], STEEL, 0, { turn: [0, 0, 0.4] });
      a.cylinder(0.035, 0.12, [0.1, 0.03, 0.635], 0xd9a441, 0.005, 9);
      for (const x of SIDES) for (const y of SIDES) a.cylinder(0.04, 0.03, [x * 0.13, y * 0.09, 0.05], IRON, 0, 9, { turn: [0, UP, 0] });
    });
    return a;
  },
  dance_machine: () => {
    const a = new Carver(733, 0.25);
    a.box([1.3, 1.1, 0.02], [0, -0.1, 0.01], 0x2b2946, 0.005);
    for (const side of SIDES) {
      a.at([side * 0.32, -0.12, 0.02], [0, 0, 0], () => {
        a.box([0.62, 0.8, 0.02], [0, 0, 0.005], STEEL, 0.005);
        for (const [x, y, color] of ARROWS) a.box([0.19, 0.19, 0.012], [x * 0.85, y, 0.02], color, 0.003, LIT);
        a.box([0.17, 0.17, 0.012], [0, 0, 0.02], IRON, 0.003);
      });
      a.tube([[side * 0.62, -0.02, 0.01], [side * 0.62, -0.02, 0.92], [side * 0.18, -0.02, 0.92], [side * 0.18, 0.2, 0.7]], 0.026, 0xd9a441, 8);
      a.box([0.24, 0.4, 1.1], [side * 0.46, 0.58, 0.55], 0x6a4fb0, 0.03);
      for (const z of [0.34, 0.76]) {
        a.cylinder(0.095, 0.02, [side * 0.46, 0.375, z], IRON, 0, 18, { turn: [UP, 0, 0] });
        a.cylinder(0.035, 0.03, [side * 0.46, 0.37, z], 0xf0487a, 0, 12, { turn: [UP, 0, 0], glow: true });
      }
    }
    a.box([0.7, 0.36, 1.1], [0, 0.6, 0.55], 0x2b2946, 0.02);
    a.box([1.1, 0.34, 0.7], [0, 0.6, 1.44], 0xc2486a, 0.04);
    a.box([0.86, 0.02, 0.5], [0, 0.42, 1.45], 0x3a2f78, 0, LIT);
    for (const [i, [x, y, color]] of ARROWS.entries()) a.box([0.09, 0.012, 0.09], [-0.24 + i * 0.16, 0.405, 1.34 + (x + y) * 0.5], color, 0, { turn: [0, UP / 2, 0], glow: true });
    a.box([1.16, 0.2, 0.18], [0, 0.6, 1.89], 0x4ad0d8, 0.03, LIT);
    return a;
  },
};
