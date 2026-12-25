import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { lining } from "../lining.ts";
import { print } from "../print.ts";
import { mop } from "../typist.ts";
import { TYPE, typeOf, TYPES } from "./paper.ts";
import { DECK, LIFT } from "./shiftPlan.ts";
import { CLOCK_RADIUS, FLAP, GATE } from "./sizes.ts";
import { typewriter } from "./typewriter.ts";

const [IRON, IRON_LIT, BRASS, RUST, ENAMEL] = [0x2c3037, 0x474d57, 0xa8833f, 0x74452c, 0xcfc8b4] as const;
const [WOOD, WOOD_DARK, PAPER, INK, CLOTH] = [0x6b4a30, 0x3d2a1d, 0xdcd2b8, 0x1d1b1a, 0x5d2529] as const;
const [LAMP, WHITE, COFFEE] = [0xffc36b, 0xffffff, 0x2b1609] as const;
const CREAM_INSIDE = 0xf2dfae;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const PAINTED = { paint: true } as const;
const LIT = { glow: true } as const;

function shoe(a: Carver, side: number): void {
  const sole: [number, number][] = [[-0.045, -0.15], [0.035, -0.15], [0.045, -0.06], [0.036, 0], [0.056, 0.09], [0.03, 0.165], [-0.02, 0.17], [-0.05, 0.1], [-0.036, 0]];
  a.at([side * 0.115, 0, 0.004], [0, 0, -side * 0.1], () => a.plate(sole.map(([x, y]) => [x * side, y]), 0.008, [0, 0, 0], WHITE, 0, PAINTED));
}

export const FITTINGS = {
  ...Object.fromEntries(TYPES.map((letter) => [typeOf(letter), () => {
    const a = new Carver(4300 + letter.charCodeAt(0), 0);
    print(a, letter, TYPE.size, [0, 0, 0], INK, [0, 0, 0], TYPE.thick);
    return a;
  }])),
  gate: () => {
    const a = new Carver(4201, 0.3);
    const half = GATE.wide / 2;
    for (let x = -half + 0.16; x < half; x += 0.38) a.cylinder(0.022, GATE.high, [x, 0, 0], IRON_LIT, 0, 7);
    for (const z of [0.05, 0.9, 1.7, GATE.high - 0.05]) a.box([GATE.wide - 0.05, 0.05, 0.05], [0, 0, z], IRON, 0.008);
    a.box([GATE.wide - 0.05, 0.09, 0.12], [0, 0, 0.06], IRON, 0.02);
    a.ring(0.34, 0.03, [0, -0.02, 1.3], BRASS, 20, 6, [UP, 0, 0]);
    a.tube([[0, -0.03, 1.02], [0, -0.03, 1.58]], 0.022, BRASS, 6);
    a.tube([[-0.18, -0.03, 1.3], [0.18, -0.03, 1.3]], 0.022, BRASS, 6);
    return a;
  },
  gate_slot: () => {
    const a = new Carver(4202, 0.4);
    a.box([GATE.wide, 0.5, 0.55], [0, 0, 2.95], IRON, 0.04);
    a.cylinder(0.2, GATE.wide - 0.4, [-GATE.wide / 2 + 0.2, 0, 2.72], RUST, 0.02, 12, { turn: [0, UP, 0] });
    for (const side of SIDES) a.box([0.12, 0.26, 2.8], [side * (GATE.wide / 2 - 0.05), 0, 1.4], IRON, 0.02);
    return a;
  },
  lift_cage: () => {
    const a = new Carver(4203, 0.4);
    const [w, d] = [LIFT.wide / 2, LIFT.deep];
    a.box([LIFT.wide, d, 0.06], [0, d / 2, -0.03], IRON);
    a.box([LIFT.wide, 0.05, 2.3], [0, d, 1.15], WOOD_DARK);
    for (const side of SIDES) {
      a.box([0.05, d, 0.95], [side * w, d / 2, 0.475], WOOD_DARK);
      a.box([0.06, d, 0.06], [side * w, d / 2, 0.98], BRASS, 0.01);
      for (let y = 0.2; y < d; y += 0.3) a.cylinder(0.012, 1.25, [side * w, y, 1], BRASS, 0, 6);
      a.box([0.11, 0.11, 2.4], [side * w, 0, 1.2], IRON, 0.015);
    }
    a.box([LIFT.wide + 0.1, d, 0.1], [0, d / 2, 2.35], WOOD_DARK, 0.02);
    a.cylinder(0.16, 0.05, [0, d / 2, 2.26], LAMP, 0.01, 14, LIT);
    a.lathe([[0.3, 0], [0.3, 0.03], [0.27, 0.05]], [0, -0.04, 2.62], BRASS, 20, { turn: [UP, 0, 0], stretch: [1, 1, 1] });
    for (let i = 0; i < 7; i += 1) {
      const angle = Math.PI * (1 - i / 6);
      a.box([0.012, 0.012, 0.05], [Math.cos(angle) * 0.22, -0.1, 2.62 + Math.sin(angle) * 0.22], INK, 0, { turn: [0, UP - angle, 0] });
    }
    a.tube([[0, -0.11, 2.62], [0.2, -0.11, 2.66]], 0.01, CLOTH, 5);
    for (const x of [-0.05, 0.05]) a.tube([[x, d / 2, 2.4], [x, d / 2, 3.6]], 0.018, IRON, 6);
    return a;
  },
  prints: () => {
    const a = new Carver(4204, 0.05);
    a.lathe([[0.42, 0], [0.418, 0.018], [0.41, 0.022], [0.39, 0.022], [0.385, 0.012]], [0, 0, 0], BRASS, 40, { isOpen: true, smooth: 40 });
    a.lathe([[0.386, 0.012], [0, 0.0121]], [0, 0, 0], IRON, 40, { isOpen: true });
    return a;
  },
  prints_glow: () => {
    const a = new Carver(4205, 0.05);
    for (const side of SIDES) shoe(a, side);
    return a;
  },
  urn: () => {
    const a = new Carver(4206, 0.3);
    a.box([1, 0.56, 0.04], [0, 0, 0.8], WOOD, 0.012);
    a.box([0.94, 0.5, 0.03], [0, 0, 0.24], WOOD, 0.01);
    for (const x of SIDES) for (const y of SIDES) {
      a.cylinder(0.018, 0.74, [x * 0.45, y * 0.23, 0.08], IRON_LIT, 0, 7);
      a.cylinder(0.05, 0.03, [x * 0.45 - 0.015, y * 0.23, 0.05], INK, 0.005, 10, { turn: [0, UP, 0] });
    }
    a.at([-0.22, 0.02, 0.82], [0, 0, 0], () => {
      a.lathe([[0.15, 0], [0.19, 0.012], [0.19, 0.03], [0.165, 0.045], [0.165, 0.075], [0.188, 0.095], [0.196, 0.14], [0.2, 0.35], [0.206, 0.362], [0.206, 0.378], [0.192, 0.39], [0.15, 0.46], [0.075, 0.5], [0.04, 0.51], [0.024, 0.53], [0.024, 0.555], [0.04, 0.575], [0.036, 0.6], [0, 0.615]], [0, 0, 0], BRASS, 24, { smooth: 50 });
      for (const x of SIDES) {
        a.tube([[x * 0.19, 0, 0.2], [x * 0.25, 0, 0.21], [x * 0.265, 0, 0.27], [x * 0.25, 0, 0.325], [x * 0.195, 0, 0.335]], 0.011, IRON, 8);
        a.cylinder(0.017, 0.07, [x * 0.262, 0, 0.235], WOOD_DARK, 0.004, 12);
      }
      a.cylinder(0.022, 0.05, [0, -0.17, 0.1], BRASS, 0.004, 14, { turn: [UP, 0, 0] });
      a.tube([[0, -0.21, 0.1], [0, -0.262, 0.1], [0, -0.276, 0.086], [0, -0.278, 0.06]], 0.0135, BRASS, 10);
      a.cylinder(0.009, 0.045, [0, -0.236, 0.11], BRASS, 0.002, 10);
      a.box([0.075, 0.014, 0.014], [0, -0.236, 0.16], CLOTH, 0.005);
      a.tube([[0.07, -0.192, 0.15], [0.07, -0.215, 0.15], [0.07, -0.215, 0.33], [0.07, -0.192, 0.33]], 0.008, BRASS, 7);
      a.cylinder(0.0095, 0.09, [0.07, -0.2155, 0.165], COFFEE, 0, 10);
      a.cylinder(0.0095, 0.06, [0.07, -0.2155, 0.255], 0x9fb0ae, 0, 10);
      a.box([0.13, 0.006, 0.06], [-0.035, -0.2035, 0.27], ENAMEL, 0.002);
      print(a, "STAFF", 0.028, [-0.035, -0.2075, 0.27], INK, [0, 0, 0], 0.005);
      for (let i = 0; i < 12; i += 1) a.lathe([[0.006, 0], [0, 0.004]], [Math.cos((i / 12) * Math.PI * 2) * 0.206, Math.sin((i / 12) * Math.PI * 2) * 0.206, 0.37], BRASS, 5, { turn: [0, UP, (i / 12) * Math.PI * 2], isOpen: true });
      a.ball(0.007, [0, -0.278, 0.045], COFFEE, 1, { stretch: [0.8, 0.8, 1.5] });
    });
    for (let i = 0; i < 4; i += 1) a.lathe([[0.03, 0], [0.066, 0.012]], [0.2, 0.08, 0.82 + i * 0.013], ENAMEL, 14, { isOpen: true });
    a.box([0.3, 0.004, 0.18], [0.24, -0.27, 0.68], PAPER, 0, { turn: [0.05, 0.03, 0] });
    print(a, "ONE CUP", 0.05, [0.24, -0.276, 0.7], INK, [0.05, 0.03, 0], 0.008);
    print(a, "EACH", 0.05, [0.24, -0.276, 0.63], INK, [0.05, 0.03, 0], 0.008);
    return a;
  },
  cup: () => {
    const a = new Carver(4207, 0.05);
    a.lathe([[0.024, 0], [0.026, 0.004], [0.037, 0.014], [0.043, 0.04], [0.045, 0.083], [0.0465, 0.086], [0.0435, 0.086], [0.0415, 0.066]], [0, 0, 0], ENAMEL, 24, { smooth: 60, isOpen: true });
    a.lathe([[0.0444, 0.068], [0.0452, 0.076]], [0, 0, 0], CLOTH, 24, { isOpen: true });
    a.lathe([[0.042, 0], [0, 0.0008]], [0, 0, 0.068], COFFEE, 20, { isOpen: true });
    a.tube([[0.042, 0, 0.07], [0.06, 0, 0.073], [0.072, 0, 0.06], [0.07, 0, 0.038], [0.055, 0, 0.026], [0.039, 0, 0.026]], 0.0048, ENAMEL, 8);
    return a;
  },
  saucer: () => {
    const a = new Carver(4208, 0.05);
    a.lathe([[0.03, 0], [0.075, 0.014], [0.07, 0.016], [0.03, 0.006]], [0, 0, 0], ENAMEL, 16);
    return a;
  },
  crank_post: () => {
    const a = new Carver(4209, 0.3);
    a.box([0.34, 0.4, 0.07], [0, 0, 0.035], IRON, 0.015);
    for (const side of SIDES) a.box([0.05, 0.34, 0.92], [side * 0.13, 0, 0.5], IRON_LIT, 0.015, { taper: 0.6 });
    a.cylinder(0.12, 0.2, [-0.1, 0, 0.88], RUST, 0.015, 20, { turn: [0, UP, 0] });
    for (let i = 0; i < 5; i += 1) a.ring(0.128, 0.012, [-0.07 + i * 0.035, 0, 0.88], 0x8d8a80, 16, 4, [0, UP, 0]);
    a.cylinder(0.15, 0.022, [-0.186, 0, 0.88], IRON_LIT, 0.003, 28, { turn: [0, UP, 0] });
    for (let i = 0; i < 18; i += 1) a.box([0.02, 0.026, 0.034], [-0.175, Math.sin((i / 18) * Math.PI * 2) * 0.16, 0.88 + Math.cos((i / 18) * Math.PI * 2) * 0.16], IRON_LIT, 0, { turn: [-(i / 18) * Math.PI * 2, 0, 0] });
    a.tube([[-0.175, -0.2, 0.74], [-0.175, -0.19, 0.9], [-0.175, -0.165, 0.96]], 0.01, BRASS, 7);
    a.cylinder(0.02, 0.03, [-0.19, -0.2, 0.74], BRASS, 0.004, 12, { turn: [0, UP, 0] });
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.014, 0.012, [x * 0.13, y * 0.16, 0.07], BRASS, 0.003, 6);
    a.box([0.012, 0.16, 0.075], [0.158, 0, 0.5], ENAMEL, 0.003);
    print(a, "MIND IT", 0.028, [0.1655, 0, 0.5], INK, [0, 0, UP], 0.005);
    return a;
  },
  crank_arm: () => {
    const a = new Carver(4210, 0.2);
    a.cylinder(0.035, 0.12, [0, 0, 0], IRON, 0.006, 10, { turn: [0, UP, 0] });
    a.box([0.03, 0.045, 0.34], [0.1, 0, 0.15], IRON_LIT, 0.008);
    a.cylinder(0.024, 0.16, [0.1, 0, 0.3], WOOD, 0.008, 10, { turn: [0, UP, 0] });
    return a;
  },
  deck: () => {
    const a = new Carver(4211, 0.3);
    for (let i = 0; i < 9; i += 1) a.box([DECK.long / 9 - 0.012, DECK.wide, 0.05], [-DECK.long / 2 + (i + 0.5) * (DECK.long / 9), 0, -0.025], i % 3 === 1 ? WOOD_DARK : WOOD, 0.006);
    for (const y of SIDES) {
      a.box([DECK.long, 0.07, 0.1], [0, y * (DECK.wide / 2 - 0.05), -0.1], IRON, 0.01);
      for (const x of SIDES) a.tube([[x * 0.95, y * 1.05, 0], [x * 0.95, y * 1.05, 0.95]], 0.02, IRON_LIT, 7);
      a.tube([[-0.95, y * 1.05, 0.93], [0.95, y * 1.05, 0.93]], 0.022, BRASS, 7);
      for (const x of SIDES) a.tube([[x * 0.95, y * 1.05, 0.93], [x * 0.35, y * 0.3, 2.62]], 0.012, 0x8d8a80, 5);
    }
    a.cylinder(0.09, 0.8, [-0.4, 0, 2.66], IRON, 0.01, 10, { turn: [0, UP, 0] });
    return a;
  },
  cable: () => {
    const a = new Carver(4212, 0.05);
    for (const y of [-0.06, 0.06]) a.tube([[-0.5, y, 0], [0.5, y, 0]], 0.014, 0x8d8a80, 5);
    return a;
  },
  plank: () => {
    const a = new Carver(4213, 0.2);
    for (const y of [-0.34, 0, 0.34]) a.box([1, 0.32, 0.05], [0, y, -0.025], y === 0 ? WOOD : WOOD_DARK, 0.006);
    return a;
  },
  typing_table: () => {
    const a = new Carver(4214, 0.3);
    a.box([1.05, 0.56, 0.035], [0, 0, 0.985], WOOD, 0.01);
    for (const x of SIDES) for (const y of SIDES) a.box([0.05, 0.05, 0.97], [x * 0.48, y * 0.24, 0.485], WOOD_DARK, 0.008);
    a.box([0.96, 0.03, 0.12], [0, 0.24, 0.9], WOOD_DARK);
    return a;
  },
  typewriter: () => {
    const a = new Carver(4215, 0.2);
    typewriter(a);
    return a;
  },
  desk_lamp: () => {
    const a = new Carver(4216, 0.2);
    a.lathe([[0.1, 0], [0.102, 0.012], [0.09, 0.022], [0.03, 0.03], [0.018, 0.05]], [0, 0, 0], BRASS, 28, { smooth: 50 });
    a.tube([[0, 0, 0.04], [0, 0.012, 0.14], [0, 0.02, 0.24], [0, 0.005, 0.33], [0, -0.04, 0.39], [0, -0.1, 0.42], [0, -0.13, 0.44]], 0.0085, BRASS, 10);
    for (const [y, z] of [[0.02, 0.24], [-0.13, 0.445]] as const) a.ball(0.016, [0, y, z], BRASS, 2);
    a.lathe([[0.135, 0], [0.139, 0.004], [0.13, 0.045], [0.1, 0.085], [0.05, 0.112], [0.028, 0.116], [0.026, 0.13]], [0, -0.13, 0.32], 0x2d5a42, 30, { smooth: 70, isOpen: true });
lining(a, [[0.026, 0.108], [0.09, 0.08], [0.127, 0.044], [0.133, 0.002]], [0, -0.13, 0.32], CREAM_INSIDE);
    a.ball(0.04, [0, -0.13, 0.355], LAMP, 2, { ...LIT, stretch: [1, 1, 1.2] });
    a.tube([[0.045, -0.13, 0.36], [0.045, -0.13, 0.27]], 0.0016, BRASS, 4);
    a.ball(0.006, [0.045, -0.13, 0.266], BRASS, 1);
    a.tube([[0, 0.09, 0.012], [0.04, 0.17, 0.006], [0.15, 0.2, 0.006]], 0.0045, INK, 5);
    return a;
  },
  old_desk: () => {
    const a = new Carver(4219, 0.3);
    a.box([1.9, 0.95, 0.045], [0, 0, 0.737], WOOD, 0.012);
    a.box([1.5, 0.6, 0.004], [0, -0.05, 0.761], 0x2f4a3b);
    for (const x of SIDES) {
      a.box([0.46, 0.85, 0.7], [x * 0.68, 0, 0.36], WOOD_DARK, 0.012);
      for (let drawer = 0; drawer < 3; drawer += 1) {
        a.box([0.4, 0.02, 0.19], [x * 0.68, -0.43, 0.15 + drawer * 0.215], WOOD, 0.008);
        a.ball(0.016, [x * 0.68, -0.45, 0.15 + drawer * 0.215], BRASS, 1);
      }
    }
    a.box([0.95, 0.03, 0.55], [0, 0.4, 0.44], WOOD_DARK);
    a.box([0.2, 0.012, 0.1], [-0.68, -0.438, 0.655], ENAMEL, 0.006);
    print(a, "385", 0.066, [-0.68, -0.446, 0.655], INK, [0, 0, 0], 0.014);
    for (let i = 0; i < 9; i += 1) a.box([0.21, 0.29, 0.006], [0.66 + a.random() * 0.03, 0.1 + a.random() * 0.03, 0.765 + i * 0.006], PAPER, 0, { turn: [0, 0, (a.random() - 0.5) * 0.3] });
    return a;
  },
  old_chair: () => {
    const a = new Carver(4244, 0.3);
    a.cylinder(0.235, 0.05, [0, 0, 0.425], WOOD, 0.015, 18);
    for (let i = 0; i < 4; i += 1) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      a.tube([[Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0.43], [Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0]], 0.02, WOOD_DARK, 7);
    }
    a.tube(Array.from({ length: 9 }, (_, i): Vec => [Math.cos((i / 8) * Math.PI) * 0.22, -0.08 - Math.sin((i / 8) * Math.PI) * 0.15, 0.62 + Math.sin((i / 8) * Math.PI) * 0.3]), 0.018, WOOD_DARK, 7);
    for (const x of [-0.12, 0, 0.12]) a.tube([[x, -0.17, 0.45], [x * 0.9, -0.215, 0.86]], 0.011, WOOD, 6);
    return a;
  },
  pendant: () => {
    const a = new Carver(4217, 0.2);
    a.tube([[0, 0, 0.15], [0.004, 0, 0.6], [0, 0, 1.1]], 0.006, INK, 5);
    a.lathe([[0.21, 0], [0.213, 0.008], [0.19, 0.03], [0.12, 0.075], [0.05, 0.1], [0.034, 0.11], [0.034, 0.15], [0.02, 0.165]], [0, 0, 0], 0x25423f, 26, { isOpen: true, smooth: 50 });
    lining(a, [[0.03, 0.088], [0.11, 0.07], [0.185, 0.026], [0.207, 0.002]], [0, 0, 0], ENAMEL);
    a.ball(0.042, [0, 0, 0.02], 0xd7ecff, 2, { ...LIT, stretch: [1, 1, 1.25] });
    return a;
  },
  staff_board: () => {
    const a = new Carver(4218, 0.2);
    a.box([2.1, 0.12, 0.74], [0, 0, 0], IRON, 0.02);
    a.box([2.16, 0.14, 0.05], [0, 0, 0.38], BRASS, 0.012);
    print(a, "STAFF ON SHIFT", 0.125, [-0.2, -0.066, 0.03], LAMP, [0, 0, 0], 0.016, LIT);
    for (const x of SIDES) a.tube([[x * 0.9, 0, 0.38], [x * 0.9, 0, 1.1]], 0.014, IRON, 6);
    return a;
  },
  ...Object.fromEntries([1, 2, 3, 4, 5].map((count) => [`flap_${count}`, () => {
    const a = new Carver(4220 + count, 0.05);
    a.box([FLAP.wide, 0.03, FLAP.high], [0, 0, 0], INK, 0.012);
    print(a, String(count), 0.36, [0, -0.02, 0], count === 5 ? 0xff5b45 : LAMP, [0, 0, 0], 0.034, LIT);
    a.box([FLAP.wide, 0.05, 0.008], [0, 0, 0], INK);
    return a;
  }])) as Record<`flap_${1 | 2 | 3 | 4 | 5}`, () => Carver>,
  clock_face: () => {
    const a = new Carver(4230, 0.2);
    a.lathe([[CLOCK_RADIUS + 0.05, 0], [CLOCK_RADIUS + 0.05, 0.08], [CLOCK_RADIUS, 0.1], [CLOCK_RADIUS, 0.07], [0, 0.07]], [0, 0, 0], ENAMEL, 28, { turn: [UP, 0, 0] });
    a.ring(CLOCK_RADIUS + 0.03, 0.03, [0, -0.09, 0], IRON, 28, 6, [UP, 0, 0]);
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const isBar = i % 4 === 0;
      a.box([isBar ? 0.04 : 0.018, 0.01, isBar ? 0.12 : 0.07], [Math.sin(angle) * (CLOCK_RADIUS - 0.09), -0.076, Math.cos(angle) * (CLOCK_RADIUS - 0.09)], INK, 0, { turn: [0, angle, 0] });
    }
    return a;
  },
  clock_hand: () => {
    const a = new Carver(4231, 0.05);
    a.box([0.022, 0.012, CLOCK_RADIUS * 0.95], [0, -0.092, CLOCK_RADIUS * 0.3], 0xa52b22, 0.003);
    a.cylinder(0.035, 0.02, [0, -0.085, 0], INK, 0.004, 12, { turn: [UP, 0, 0] });
    return a;
  },
  dust: () => {
    const a = new Carver(4240, 0);
    for (let i = 0; i < 26; i += 1) a.ball(0.006 + a.random() * 0.014, [(a.random() - 0.5) * 0.35, (a.random() - 0.5) * 0.35, a.random() * 1.1], 0x8b7358, 1);
    return a;
  },
  ticket: () => {
    const a = new Carver(4241, 0.05);
    a.box([0.17, 0.004, 0.09], [0, 0, 0], PAPER, 0.001);
    print(a, "TICKET", 0.02, [0, -0.003, 0.018], CLOTH, [0, 0, 0], 0.0044);
    print(a, "0000001", 0.022, [0, -0.003, -0.018], INK, [0, 0, 0], 0.0044);
    return a;
  },
  mop: () => {
    const a = new Carver(4242, 0.2);
    mop(a);
    return a;
  },
} satisfies Recipes;
