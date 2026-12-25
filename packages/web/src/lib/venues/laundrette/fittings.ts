import { Carver } from "../../world/carver.ts";
import { MATTE_CODE } from "../../world/kitFormat.ts";
import { GLOSSY, POLISHED, screw } from "../../world/pieces/fittings.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, IRON, LEAVES, LIT, SIDES, TAU, turned, UP } from "../../world/shopJoinery.ts";
import { BAR, LINES, RAIL, ROOM, STAND, WET } from "./sizes.ts";
import { CORAL, DRUM_STEEL, HONEY, NAVY, PINE } from "./palette.ts";

const TESSERAE = [0xb9d3c4, 0xa8c1b0, 0xe9efe6, 0xe9efe6, 0xcfe0d4, 0x7fa99b] as const;

export const FITTINGS = {
  grandstand: () => {
    const a = new Carver(9051, 0.45);
    const { tiers, tread, rise, length } = STAND;
    for (let tier = 0; tier < tiers; tier += 1) {
      const top = rise * (tier + 1);
      const y = tread * (tier + 0.5);
      a.box([length, tread - 0.03, top - 0.06], [0, y + 0.02, (top - 0.06) / 2], tier === 0 ? PINE : 0xb07d48, 0.008);
      along(5, tread + 0.02, (plank, i) => a.box([length + 0.06, (tread + 0.02) / 5 - 0.008, 0.05], [0, y + plank - 0.01, top - 0.03], blend(HONEY, i % 2 ? 0xffffff : 0x8a5a2c, 0.05 + a.random() * 0.1), 0.012));
    }
    along(4, length - 0.2, (x) => a.box([0.98, 0.02, 0.24], [x, 0.012, 0.18], 0x1f3d3a, 0.02));
    for (const side of SIDES) {
      const x = side * (length / 2 + 0.07);
      const [low, high] = [[x, 0.1, 0.92], [x, tread * tiers - 0.08, rise * tiers + 0.62]] as const;
      a.tube([[x, 0.1, 0], low, high, [x, tread * tiers - 0.08, 0]], 0.022, BRASS, 7);
      a.cylinder(0.02, (low[2] + high[2]) / 2, [x, (low[1] + high[1]) / 2, 0], BRASS, 0, 7);
    }
    return a;
  },
  soap_bar: () => {
    const a = new Carver(9052, 0.35);
    const { w } = BAR;
    a.box([w - 0.3, 0.62, 0.94], [0, 0.02, 0.47], PINE, 0.01);
    for (const side of SIDES) a.cylinder(0.31, 0.94, [side * (w / 2 - 0.15), 0.02, 0], PINE, 0.01, 24);
    along(16, w - 0.34, (x) => a.lathe([[0.075, 0], [0.075, 0.84]], [x, -0.27, 0.1], blend(PINE, 0xffffff, 0.09), 8, { isOpen: true, smooth: 60 }));
    a.box([w - 0.3, 0.84, 0.06], [0, 0, 0.97], HONEY, 0.02);
    for (const side of SIDES) a.cylinder(0.42, 0.06, [side * (w / 2 - 0.15), 0, 0.94], HONEY, 0.02, 36);
    a.box([w - 0.36, 0.012, 0.1], [0, -0.296, 0.056], BRASS, 0.002, POLISHED);
    along(9, w - 0.6, (x) => screw(a, [x, -0.302, 0.085]));
    a.tube([[-w / 2 + 0.2, -0.38, 0.16], [w / 2 - 0.2, -0.38, 0.16]], 0.022, BRASS, 8);
    along(4, w - 0.8, (x) => a.tube([[x, -0.36, 0.16], [x, -0.26, 0.16]], 0.012, BRASS, 6));
    return a;
  },
  folding_table: () => {
    const a = new Carver(9053, 0.3);
    a.box([2.9, 0.78, 0.055], [0, 0, 0.88], HONEY, 0.018);
    a.box([2.7, 0.6, 0.1], [0, 0, 0.8], PINE, 0.01);
    for (const x of SIDES) for (const y of SIDES) turned(a, [[0.03, 0], [0.04, 0.06], [0.028, 0.12], [0.045, 0.5], [0.05, 0.76]], [x * 1.25, y * 0.26, 0], PINE, 12);
    a.box([2.4, 0.5, 0.03], [0, 0, 0.24], HONEY, 0.01);
    a.box([1.15, 0.6, 0.012], [-0.72, 0, 0.913], 0xe9eef0, 0.004);
    for (let i = 0; i < 11; i += 1) a.box([0.004, i % 5 ? 0.05 : 0.09, 0.002], [0.1 + i * 0.12, -0.32, 0.9085], NAVY);
    return a;
  },
  laundry_trolley: () => {
    const a = new Carver(9054, 0.25);
    for (const x of SIDES) for (const y of SIDES) {
      a.cylinder(0.045, 0.03, [x * 0.36, y * 0.2 + 0.015, 0.05], IRON, 0.006, 12, { turn: [UP, 0, 0] });
      a.box([0.03, 0.05, 0.05], [x * 0.36, y * 0.2, 0.1], DRUM_STEEL, 0.008);
    }
    const loop = (z: number, w: number, d: number): Vec[] => [[-w, -d, z], [w, -d, z], [w, d, z], [-w, d, z]];
    for (const [z, w, d] of [[0.13, 0.36, 0.21], [0.42, 0.41, 0.25], [0.72, 0.45, 0.28]] as const) a.tube(loop(z, w, d), 0.012, 0xffffff, 6, { isClosed: true, code: CHROME_CODE });
    for (const side of SIDES) {
      along(9, 0.8, (x) => a.tube([[x * 0.86, side * 0.21, 0.13], [x * 1.06, side * 0.28, 0.72]], 0.005, DRUM_STEEL, 4));
      along(5, 0.46, (y) => a.tube([[side * 0.36, y * 0.86, 0.13], [side * 0.45, y * 1.1, 0.72]], 0.005, DRUM_STEEL, 4));
      a.tube([[side * 0.42, 0, 0.2], [side * 0.42, 0, 1.72]], 0.015, 0xffffff, 8, { code: CHROME_CODE });
    }
    a.box([0.7, 0.4, 0.02], [0, 0, 0.14], DRUM_STEEL, 0.004);
    a.tube([[-0.5, 0, 1.72], [0.5, 0, 1.72]], 0.017, 0xffffff, 8, { code: CHROME_CODE });
    for (const x of SIDES) a.ball(0.025, [x * 0.5, 0, 1.72], CORAL, 2);
    return a;
  },
  sock_board: () => {
    const a = new Carver(9055, 0.12);
    a.box([1.5, 0.04, 1.02], [0, -0.02, 0], NAVY, 0.012);
    a.box([1.4, 0.01, 0.92], [0, -0.043, 0], 0xf1e4c8, 0.004);
    a.write("LOST A SOCK?", 0.1, [0, -0.054, 0.34], CORAL, [0, 0, 0], 0.009);
    for (const row of [0, 1]) a.tube([[-0.66, -0.06, 0.2 - row * 0.36], [0, -0.06, 0.185 - row * 0.36], [0.66, -0.06, 0.2 - row * 0.36]], 0.004, IRON, 4);
    return a;
  },
  wash_lamp: () => {
    const a = new Carver(9056, 0);
    a.lathe([[0.012, -0.046], [0.03, -0.03], [0.05, -0.014], [0.054, 0]], [0, 0, 0], IRON, 18, { ...GLOSSY, smooth: 50 });
    a.tube([[0, 0, -0.03], [0, 0, -0.44]], 0.0042, IRON, 6);
    a.at([0, 0, -0.5], [0, 0, 0], () => {
      a.lathe([[0.212, -0.115], [0.206, -0.094], [0.182, -0.062], [0.138, -0.03], [0.086, -0.008], [0.05, 0.006], [0.044, 0.014]], [0, 0, 0], CORAL, 30, { ...GLOSSY, isOpen: true, smooth: 70 });
      a.sheet([[0.041, 0.009], [0.082, -0.013], [0.134, -0.036], [0.178, -0.068], [0.202, -0.099], [0.208, -0.115]].map(([radius, z]) => Array.from({ length: 31 }, (_, i): Vec => [Math.cos((i / 30) * TAU) * radius!, Math.sin((i / 30) * TAU) * radius!, z!])), null, () => ({ color: 0xfbf4e6, code: GLOSSY.code }), 70);
      a.tube(Array.from({ length: 30 }, (_, i): Vec => [Math.cos((i / 30) * TAU) * 0.21, Math.sin((i / 30) * TAU) * 0.21, -0.116]), 0.0042, IRON, 5, { isClosed: true, smooth: 80 });
      a.lathe([[0.046, 0.01], [0.05, 0.016], [0.044, 0.026], [0.032, 0.032], [0.032, 0.05], [0.026, 0.057], [0.008, 0.061]], [0, 0, 0], BRASS, 18, { ...POLISHED, smooth: 35 });
      a.cylinder(0.02, 0.04, [0, 0, -0.036], 0xfbf4e6, 0.003, 12, GLOSSY);
      a.lathe([[0, -0.134], [0.02, -0.13], [0.036, -0.115], [0.041, -0.098], [0.035, -0.076], [0.02, -0.053], [0.0145, -0.036]], [0, 0, 0], 0xffe0ad, 18, { ...LIT, isOpen: true });
    });
    return a;
  },
  wash_fern: () => {
    const a = new Carver(9057, 0.1);
    turned(a, [[0.13, 0], [0.18, 0.28], [0.2, 0.3], [0.17, 0.3], [0.16, 0.26], [0, 0.25]], [0, 0, 0], CORAL, 20);
    for (let i = 0; i < 16; i += 1) {
      const angle = i * 2.4;
      a.leaf(0.45 + a.random() * 0.25, 0.16, [Math.cos(angle) * 0.05, Math.sin(angle) * 0.05, 0.27], [0.55 + (i % 4) * 0.22, 0, angle], LEAVES[i % 3]!, 0x35583a, 0.2);
    }
    return a;
  },
  rail_track: () => {
    const a = new Carver(9059, 0);
    const straight = (RAIL.to - RAIL.from) / 2 - RAIL.half;
    const loop = Array.from({ length: 40 }, (_, i): Vec => {
      const angle = (i / 40) * TAU + TAU / 80;
      return [Math.cos(angle) * RAIL.half, Math.sin(angle) * RAIL.half + Math.sign(Math.sin(angle)) * straight, 0];
    });
    a.tube(loop, 0.03, BRASS, 8, { isClosed: true, smooth: 60 });
    for (const y of [-1, 0, 1]) for (const side of SIDES) a.tube([[side * RAIL.half, y * straight, 0.02], [side * RAIL.half, y * straight, ROOM.height - RAIL.up]], 0.012, IRON, 6);
    a.box([0.4, 0.26, 0.12], [0, straight + RAIL.half + 0.05, 0.03], PINE, 0.03);
    return a;
  },
  wash_bench: () => {
    const a = new Carver(9063, 0.3);
    for (let i = 0; i < 5; i += 1) a.box([2.6, 0.11, 0.045], [0, (i - 2) * 0.122, 0.44], blend(HONEY, i % 2 ? 0xffffff : 0x8a5a2c, 0.08), 0.012);
    for (const x of [-1.05, 0, 1.05]) {
      a.tube([[x, -0.24, 0], [x, -0.24, 0.41], [x, 0.24, 0.41], [x, 0.24, 0]], 0.02, PINE, 7);
      a.tube([[x, -0.24, 0.1], [x, 0.24, 0.1]], 0.014, PINE, 6);
    }
    return a;
  },
  drying_lines: () => {
    const a = new Carver(9062, 0.2);
    const { from, to, up, into } = LINES;
    const middle = into[1];
    for (const y of into) {
      a.cylinder(0.035, up + 0.12, [from, y - middle, 0], PINE, 0.008, 10);
      a.ball(0.05, [from, y - middle, up + 0.13], BRASS, 2);
      a.box([0.05, 0.12, 0.12], [to - 0.025, y - middle, up], BRASS, 0.01);
      a.tube([[from, y - middle, up], [(from + to) / 2, y - middle, up - 0.015], [to, y - middle, up]], 0.006, DRUM_STEEL, 4);
    }
    a.tube([[from, into[0] - middle, up + 0.05], [from, into[2] - middle, up + 0.05]], 0.02, PINE, 8);
    return a;
  },
  towel_board: () => {
    const a = new Carver(9061, 0.15);
    a.box([1.5, 0.32, 0.04], [0, -0.16, 0], HONEY, 0.012);
    for (const x of SIDES) a.tube([[x * 0.6, -0.01, -0.2], [x * 0.6, -0.12, -0.12], [x * 0.6, -0.27, -0.02]], 0.014, BRASS, 6, { smooth: 70 });
    return a;
  },
  wet_mosaic: () => {
    const a = new Carver(9061, 0);
    const { w, d, across, deep } = WET;
    const rows = Array.from({ length: deep + 1 }, (_, row) => Array.from({ length: across + 1 }, (__, i): Vec => [(i / across - 0.5) * w, (row / deep - 0.5) * d, 0.003]));
    a.sheet(rows, [0, 0, -1], (row, column) => ({ color: row === 0 ? PINE : any(a, TESSERAE), code: MATTE_CODE }));
    return a;
  },
  floor_drain: () => {
    const a = new Carver(9060, 0);
    a.box([5.6, 0.16, 0.012], [0, 0, 0.004], 0x59646b, 0.003);
    along(56, 5.5, (x) => a.box([0.05, 0.12, 0.004], [x, 0, 0.011], DRUM_STEEL));
    return a;
  },
} as const;
