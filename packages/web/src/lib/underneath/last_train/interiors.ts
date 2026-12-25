import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { print } from "../print.ts";
import { sitting } from "../habit.ts";
import { HABITS } from "../seat.ts";
import { mop } from "../typist.ts";
import { COACH, INSIDE, TABLE } from "./sizes.ts";

const [WHITE, WOOD, WOOD_DARK, BRASS, IRON, INK, PLUSH, PAPER] = [0xffffff, 0x6b4a30, 0x35241a, 0xa8833f, 0x2a2e34, 0x111214, 0x6d2228, 0xd9cfb4] as const;
const [NEWSPRINT, STALK, STALK_ROOT, STALK_PALE, SOIL, SOIL_PALE] = [0x55503f, 0x4a7a3a, 0x5b6a3c, 0x6f9c48, 0x2c2018, 0x57432f] as const;
const TAU = Math.PI * 2;
const [LAMP, WATER, STEM, EAR, ENAMEL, STEEL, COLD, GREEN] = [0xffc777, 0x2f5f66, 0xb08d3a, 0xe0b04c, 0xd8d2c0, 0x8b9096, 0xd6f0ff, 0x57f0a0] as const;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const LIT = { glow: true } as const;
const PAINTED = { paint: true } as const;

const half = INSIDE.wide / 2;

function bench(a: Carver, facing: number): void {
  a.box([0.5, 0.95, 0.12], [0, 0, 0.42], PLUSH, 0.04);
  a.box([0.12, 0.95, 0.66], [-facing * 0.25, 0, 0.78], PLUSH, 0.04, { turn: [0, facing * 0.14, 0] });
  a.box([0.46, 0.9, 0.34], [0, 0, 0.18], WOOD_DARK, 0.015);
  a.box([0.16, 0.99, 0.05], [-facing * 0.3, 0, 1.13], WOOD, 0.015);
}

export const INTERIOR_MODELS = {
  shell: () => {
    const a = new Carver(5201, 0.4);
    const long = INSIDE.section;
    a.box([long, INSIDE.wide, 0.08], [0, 0, -0.045], WOOD_DARK);
    for (let i = 0; i < 9; i += 1) a.box([long, INSIDE.wide / 9 - 0.008, 0.012], [0, (i - 4) * (INSIDE.wide / 9), -0.004], blend(WOOD_DARK, WOOD, a.random() * 0.5));
    for (const side of SIDES) {
      const y = side * (half + 0.05);
      a.box([long, 0.1, 0.82], [0, y, 0.41], WHITE, 0, PAINTED);
      a.box([long, 0.1, 0.52], [0, y, 2.24], WHITE, 0, PAINTED);
      for (const x of SIDES) a.box([0.62, 0.1, 1.2], [x * (long / 2 - 0.31), y, 1.4], WHITE, 0, PAINTED);
      a.box([long, 0.16, 0.05], [0, y - side * 0.03, 0.83], BRASS, 0.012);
      for (const [w, d, x, z] of [[1.5, 0.05, 0, 1.99], [1.5, 0.05, 0, 0.88]] as const) a.box([w, 0.14, d], [x, y - side * 0.02, z], WOOD, 0.01);
      for (const x of SIDES) a.box([0.05, 0.14, 1.16], [x * 0.71, y - side * 0.02, 1.43], WOOD, 0.01);
      a.box([0.03, 0.05, 1.1], [0, y, 1.43], WOOD);
      a.box([long, 0.34, 0.03], [0, side * (half - 0.18), 2.08], BRASS, 0.008);
      for (let i = 0; i < 6; i += 1) a.tube([[-long / 2 + (i + 0.5) * (long / 6), side * (half - 0.02), 2.05], [-long / 2 + (i + 0.5) * (long / 6), side * (half - 0.36), 2.14]], 0.008, BRASS, 5);
    }
    a.box([long, INSIDE.wide, 0.06], [0, 0, INSIDE.high + 0.03], WHITE, 0, PAINTED);
    for (const x of SIDES) a.box([0.09, INSIDE.wide, 0.07], [x * (long / 2 - 0.05), 0, INSIDE.high - 0.03], WOOD, 0.012);
    return a;
  },
  ceiling_lamp: () => {
    const a = new Carver(5202, 0.2);
    a.cylinder(0.16, 0.03, [0, 0, -0.03], BRASS, 0.008, 18);
    a.ball(0.115, [0, 0, -0.035], WHITE, 2, { paint: true, stretch: [1, 1, 0.6] });
    return a;
  },
  end_wall: () => {
    const a = new Carver(5203, 0.4);
    for (const side of SIDES) a.box([0.1, half - 0.45, INSIDE.high], [0, side * (0.45 + (half - 0.45) / 2), INSIDE.high / 2], WHITE, 0, PAINTED);
    a.box([0.1, 0.9, INSIDE.high - 2.02], [0, 0, 2.02 + (INSIDE.high - 2.02) / 2], WHITE, 0, PAINTED);
    for (const side of SIDES) a.box([0.15, 0.07, 2.05], [0, side * 0.46, 1.025], WOOD, 0.012);
    a.box([0.15, 0.99, 0.07], [0, 0, 2.05], WOOD, 0.012);
    a.box([0.02, 0.5, 0.17], [-0.06, 0, 2.25], INK);
    return a;
  },
  gangway: () => {
    const a = new Carver(5204, 0.4);
    a.box([1.5, 1.2, 0.05], [0, 0, -0.03], IRON);
    for (const x of [-0.3, 0.3]) a.box([0.55, 1, 0.012], [x, 0, 0], 0x5a5f66, 0.004);
    for (let i = 0; i < 6; i += 1) for (const side of SIDES) a.box([0.24, 0.12, 2.2], [-0.62 + i * 0.25, side * (0.58 + (i % 2) * 0.07), 1.1], INK, 0.03);
    for (let i = 0; i < 6; i += 1) a.box([0.24, 1.3, 0.1], [-0.62 + i * 0.25, 0, 2.2 + (i % 2) * 0.05], INK, 0.03);
    return a;
  },
  seats: () => {
    const a = new Carver(5210, 0.4);
    for (const side of SIDES) {
      a.at([-0.78, side * 0.95, 0], [0, 0, 0], () => bench(a, 1));
      a.at([0.78, side * 0.95, 0], [0, 0, 0], () => bench(a, -1));
    }
    return a;
  },
  reader: () => {
    const a = new Carver(5211, 0.4);
    a.at([0, 0, 0.12], [0, 0, 0], () => sitting(a, HABITS[1]!, true));
    a.at([0, -0.32, 0.992], [0.62, 0, 0], () => SIDES.forEach((side) => a.at([0, 0, 0], [0, 0, side * 0.24], () => {
      const page = (lift: number) => [0, 0.16, 0.325].map((up) => [0, 0.2, 0.25, 0.29].map((aside): Vec => [side * aside, lift - 3 * Math.max(0, aside - 0.2) ** 2 - 0.5 * Math.max(0, up - 0.16) ** 2, up]));
      a.sheet(page(0), [side * 0.15, 9, 0.16], () => ({ color: PAPER }));
      a.sheet(page(0.002), [side * 0.15, -9, 0.16], () => ({ color: PAPER }));
      for (let line = 0; line < 7; line += 1) for (const lift of [-0.0015, 0.0035]) a.quad(0.17, 0.007, [side * 0.112, lift, 0.122 - line * 0.016], NEWSPRINT, { turn: [0, 0, lift > 0 ? Math.PI : 0] });
      print(a, side < 0 ? "NO NEWS" : "NONE LATER", side < 0 ? 0.036 : 0.026, [side * 0.112, -0.0015, 0.153], INK, [0, 0, 0], 0.005);
      a.at([side * 0.112, -0.0085, 0.24], [0.08, 0, 0], () => {
        a.quad(0.17, 0.1, [0, 0, 0], NEWSPRINT);
        a.quad(0.17, 0.022, [0, -0.001, -0.039], INK);
        a.quad(0.05, 0.05, [side * 0.03, -0.002, 0.002], INK);
        a.quad(0.018, 0.018, [side * 0.03, -0.003, 0.004], PAPER, { turn: [0, UP / 2, 0] });
      });
    })));
    return a;
  },
  strap: () => {
    const a = new Carver(5212, 0.1);
    a.box([0.03, 0.006, 0.34], [0, 0, -0.17], WOOD_DARK);
    a.ring(0.065, 0.012, [0, 0, -0.4], ENAMEL, 14, 6, [UP, 0, 0]);
    return a;
  },
  old_ticket: () => {
    const a = new Carver(5213, 0.05);
    a.box([0.12, 0.07, 0.003], [0, 0, 0.002], 0xc9b98a);
    print(a, "LINE 4", 0.016, [0, 0.012, 0.0045], INK, [-UP, 0, 0], 0.0032);
    print(a, "5 12", 0.016, [0, -0.016, 0.0045], INK, [-UP, 0, 0], 0.0032);
    a.cylinder(0.006, 0.0012, [0.045, 0.022, 0.0035], INK, 0, 9);
    return a;
  },
  water: () => {
    const a = new Carver(5220, 0);
    a.box([INSIDE.section, INSIDE.wide, 0.03], [0, 0, 0.055], WATER);
    for (let i = 0; i < 5; i += 1) a.ring(0.08 + a.random() * 0.12, 0.004, [(a.random() - 0.5) * 2.2, (a.random() - 0.5) * 2.4, 0.073], 0x9fd0d2, 18, 4);
    return a;
  },
  rainfall: () => {
    const a = new Carver(5221, 0);
    for (let i = 0; i < 40; i += 1) {
      const [x, y, z] = [(a.random() - 0.5) * INSIDE.section, (a.random() - 0.5) * (INSIDE.wide - 0.2), a.random() * INSIDE.high];
      const long = 0.12 + a.random() * 0.13;
      for (const turn of [0, UP, UP * 2, UP * 3]) a.quad(0.006, long, [x, y, z + long / 2], 0xa9d3da, { turn: [0, 0, turn], ...(i % 3 === 0 && LIT) });
    }
    return a;
  },
  umbrella: () => {
    const a = new Carver(5222, 0.3);
    const rib = (i: number, share: number): Vec => [Math.cos((i / 8) * Math.PI * 2) * 0.52 * share, Math.sin((i / 8) * Math.PI * 2) * 0.52 * share, 0.24 * (1 - share * share)];
const cloth = [0, 0.4, 0.75, 1].map((share) => Array.from({ length: 9 }, (_, i) => rib(i, Math.max(0.01, share))));
    a.sheet(cloth, [0, 0, -3], () => ({ color: 0x262b30 }), 60);
    a.sheet(cloth, [0, 0, 9], () => ({ color: 0x1c2024 }), 60);
    a.tube([[0, 0, 0.3], [0, 0, -0.62], [0.03, 0, -0.68], [0.07, 0, -0.65]], 0.011, WOOD, 6);
    for (let i = 0; i < 8; i += 1) a.tube([rib(i, 0.02), rib(i, 0.6), rib(i, 1)], 0.005, IRON, 4);
    return a;
  },
  lantern: () => {
    const a = new Carver(5223, 0.05);
    a.cylinder(0.048, 0.018, [0, 0, -0.1], IRON, 0.005, 16);
    a.lathe([[0.03, 0], [0.041, 0.03], [0.041, 0.07], [0.026, 0.1]], [0, 0, -0.082], 0xffa14a, 14, { ...LIT, smooth: 70 });
    for (let i = 0; i < 4; i += 1) a.tube([[Math.cos(i * UP) * 0.045, Math.sin(i * UP) * 0.045, -0.085], [Math.cos(i * UP) * 0.047, Math.sin(i * UP) * 0.047, -0.03], [Math.cos(i * UP) * 0.028, Math.sin(i * UP) * 0.028, 0.02]], 0.003, BRASS, 4);
    a.lathe([[0.045, 0], [0.03, 0.02], [0.012, 0.026], [0.01, 0.04]], [0, 0, 0.016], IRON, 14, { smooth: 40 });
    a.ring(0.035, 0.003, [0, 0, 0.085], BRASS, 14, 4, [UP, 0, 0]);
    return a;
  },
  wheat: () => {
    const a = new Carver(5230, 0.4);
    a.box([INSIDE.section, INSIDE.section, 0.12], [0, 0, -0.06], 0x93692a);
    for (let i = 0; i < 30; i += 1) {
      const [x, y, high] = [(a.random() - 0.5) * 2.6, (a.random() - 0.5) * 2.6, 0.62 + a.random() * 0.36];
      const [bx, by] = [(a.random() - 0.5) * 0.24, (a.random() - 0.5) * 0.24];
      const tip: Vec = [x + bx, y + by, high];
      a.tube([[x, y, 0], [x + bx * 0.25, y + by * 0.25, high * 0.6], tip], 0.0045, STEM, 3, { sway: 0.5, foot: 0x6d5222, smooth: 180 });
      a.lathe([[0.003, 0], [0.01, 0.022], [0.0065, 0.044], [0.0105, 0.066], [0, 0.112]], tip, blend(EAR, STEM, a.random() * 0.5), 4, { sway: 1, isOpen: true, smooth: 180, turn: [-by * 3.4, bx * 3.4, i], stretch: [1.25, 0.8, 1.1] });
      a.tube([[tip[0], tip[1], high + 0.07], [tip[0] + bx * 0.6, tip[1] + by * 0.6, high + 0.2]], 0.0014, EAR, 3, { sway: 1, smooth: 180 });
    }
    return a;
  },
  path: () => {
    const a = new Carver(5231, 0.2);
    a.box([INSIDE.section, 1.3, 0.1], [0, 0, -0.045], 0xa08a62);
    for (const y of [-0.42, 0.42]) a.box([INSIDE.section, 0.06, 0.05], [0, y, 0.01], 0x7d776c, 0.01);
    for (let i = 0; i < 4; i += 1) a.box([0.2, 1.25, 0.05], [-0.98 + i * 0.65, 0, -0.012], WOOD_DARK, 0.01);
    return a;
  },
  stars: () => {
    const a = new Carver(5232, 0);
    for (let i = 0; i < 110; i += 1) {
      const wide = 0.03 + a.random() ** 4 * 0.12;
      a.quad(wide, wide, [(a.random() - 0.5) * 26, (a.random() - 0.5) * 60, a.random() * 1.5], blend(0xffffff, 0x9fc0ff, a.random()), { ...LIT, turn: [UP, 0, a.random() * UP] });
    }
    return a;
  },
  moon: () => {
    const a = new Carver(5233, 0);
    a.ball(1.6, [0, 0, 0], 0xfff1cf, 3, LIT);
    return a;
  },
  beanstalk: () => {
    const a = new Carver(5234, 0.5);
    const thick = (z: number) => 0.075 - z * 0.013;
    const strand = (z: number, side: number): Vec => {
      const [angle, out] = [z * 3.7 + side, 0.13 - z * 0.022 + 0.3 * Math.exp(-(z + 0.1) / 0.16)];
      return [Math.cos(angle) * out, Math.sin(angle) * out, z];
    };
    for (const side of [0, 2.1, 4.2]) {
      const stations = [-0.1, 0, 0.12, 0.3, 0.6, 0.95, 1.3, 1.7, 2.1, 2.5, 2.95, 3.4, 3.7];
      a.sheet(stations.map((z) => {
        const [x, y] = strand(z, side);
        return Array.from({ length: 7 }, (_, i): Vec => [x + Math.cos((i / 6) * TAU) * thick(z), y + Math.sin((i / 6) * TAU) * thick(z), z]);
      }), null, (row) => ({ color: row < 2 ? STALK_ROOT : STALK }), 80);
    }
    const heave = Array.from({ length: 12 }, () => 0.75 + a.random() * 0.5);
    a.sheet([[0.72, 0.01], [0.5, 0.07], [0.34, 0.17], [0.01, 0.12]].map(([out, up], row) => Array.from({ length: 13 }, (_, i): Vec => {
      const grown = heave[(i * (row + 1)) % 12]!;
      return [Math.cos((i / 12) * TAU) * out! * grown, Math.sin((i / 12) * TAU) * out! * grown, up! * grown];
    })), [0, 0, -9], (row, i) => ({ color: blend(SOIL, SOIL_PALE, ((i * 5 + row * 3) % 7) / 9) }), 20);
    for (let i = 0; i < 9; i += 1) a.ball(0.035 + a.random() * 0.05, [Math.cos(i * 2.4) * (0.5 + (i % 3) * 0.13), Math.sin(i * 2.4) * (0.5 + (i % 3) * 0.13), 0.03], blend(SOIL, SOIL_PALE, a.random() * 0.6), 1, { stretch: [1.2, 0.9, 0.7] });
    for (const [from, way, reach] of [[0.75, 0.6, 1], [1.45, 2.9, -1], [2.2, 4.7, 1]] as const) {
      const [x, y] = strand(from, way);
      a.tube(Array.from({ length: 15 }, (_, i): Vec => {
        const [share, turn] = [i / 14, i * 1.05 * reach];
        const out = 0.1 + 0.42 * Math.sqrt(share);
        const curl = 0.075 * share ** 1.5;
        return [x + Math.cos(way) * out + Math.cos(turn) * curl, y + Math.sin(way) * out + Math.sin(turn) * curl, from + 0.24 * share - Math.sin(turn) * curl * 0.8];
      }), 0.008, STALK_PALE, 3, { smooth: 180 });
    }
    for (let i = 1; i < 15; i += 1) a.leaf(0.6 - i * 0.02, 0.33 - i * 0.012, strand(i * 0.25, i * 2.1), [0.25, 0, i * 2.4], 0x8fbf4f, 0x3f6b34, 0.6);
    return a;
  },
  door_row: () => {
    const a = new Carver(5240, 0.4);
    for (const side of SIDES) a.at([0, side * (half - 0.32), 0], [0, 0, side > 0 ? 0 : Math.PI], () => {
      a.box([INSIDE.section, 0.08, INSIDE.high], [0, 0.04, INSIDE.high / 2], WHITE, 0, PAINTED);
      a.box([0.88, 0.05, 2.02], [0, -0.02, 1.01], WOOD, 0.015);
      a.box([0.6, 0.02, 0.8], [0, -0.05, 1.4], 0xffa94d, 0, LIT);
      a.box([0.02, 0.03, 0.8], [0, -0.06, 1.4], WOOD);
      print(a, "7", 0.15, [0, -0.055, 0.72], BRASS, [0, 0, 0], 0.024);
      a.ball(0.028, [0.36, -0.07, 0.98], BRASS, 1);
    });
    a.box([INSIDE.section, 0.9, 0.012], [0, 0, 0.006], 0x5d1f25);
    return a;
  },
  kitchen_units: () => {
    const a = new Carver(5250, 0.4);
    a.box([2.5, 0.6, 0.86], [0, 0, 0.43], 0x59645f, 0.01);
    a.box([2.56, 0.66, 0.05], [0, -0.02, 0.885], WOOD, 0.012);
    for (let i = 0; i < 4; i += 1) {
      a.box([0.59, 0.02, 0.7], [-0.93 + i * 0.62, -0.305, 0.44], 0x6e7b75, 0.012);
      a.box([0.16, 0.03, 0.02], [-0.93 + i * 0.62, -0.33, 0.72], BRASS, 0.005);
      a.box([0.59, 0.32, 0.62], [-0.93 + i * 0.62, 0.13, 1.8], 0x6e7b75, 0.012);
    }
    a.box([0.56, 0.4, 0.02], [-0.6, -0.02, 0.905], STEEL);
    a.tube([[-0.6, 0.2, 0.9], [-0.6, 0.2, 1.2], [-0.6, 0.1, 1.26], [-0.6, -0.02, 1.2]], 0.016, STEEL, 7);
    a.box([0.52, 0.36, 0.3], [0.35, 0.08, 1.07], INK, 0.02);
    a.box([0.13, 0.01, 0.055], [0.51, -0.105, 1.14], INK);
    print(a, "3 00", 0.045, [0.51, -0.112, 1.14], GREEN, [0, 0, 0], 0.008, LIT);
    for (let i = 0; i < 3; i += 1) a.lathe([[0.028, 0], [0.042, 0.02], [0.045, 0.09]], [0.8 + i * 0.13, -0.05 + (i % 2) * 0.1, 0.91], [0xb9543f, 0x4a7f93, 0xd2a23f][i]!, 12, { isOpen: true });
    return a;
  },
  fridge: () => {
    const a = new Carver(5251, 0.3);
    a.box([0.72, 0.06, 1.85], [0, 0.31, 0.93], ENAMEL, 0.01);
    for (const x of SIDES) a.box([0.05, 0.66, 1.85], [x * 0.35, 0, 0.93], ENAMEL, 0.01);
    for (const z of [0.03, 1.83]) a.box([0.72, 0.66, 0.06], [0, 0, z], ENAMEL, 0.01);
    a.box([0.64, 0.01, 1.74], [0, 0.275, 0.93], COLD, 0, LIT);
    for (const z of [0.45, 0.85, 1.25]) a.box([0.64, 0.5, 0.015], [0, 0.02, z], 0xb9d6dc);
    for (let i = 0; i < 9; i += 1) a.cylinder(0.035 + a.random() * 0.03, 0.12 + a.random() * 0.12, [-0.24 + (i % 4) * 0.16, 0.02 + a.random() * 0.12, 0.46 + Math.floor(i / 4) * 0.4], blend(0x8c3f38, 0x4f7f55, a.random()), 0, 9);
    a.at([-0.36, -0.34, 0], [0, 0, -1.95], () => {
      a.box([0.7, 0.07, 1.85], [0.35, 0, 0.93], ENAMEL, 0.02);
      a.box([0.16, 0.004, 0.16], [0.36, 0.038, 1.4], 0xf2dc6a, 0, { turn: [0, 0.1, 0] });
    });
    return a;
  },
  cupboard: () => {
    const a = new Carver(5252, 0.3);
    a.box([0.8, 0.5, 2.1], [0, 0, 1.05], 0x59645f, 0.012);
    for (const x of SIDES) a.box([0.37, 0.02, 1.96], [x * 0.19, -0.25, 1.05], 0x6e7b75, 0.012);
    return a;
  },
  mop: () => {
    const a = new Carver(5255, 0.2);
    mop(a);
    return a;
  },
  thermos: () => {
    const a = new Carver(5253, 0.1);
    a.lathe([[0.05, 0], [0.056, 0.005], [0.056, 0.014], [0.0535, 0.018]], [0, 0, 0], STEEL, 22, { smooth: 40 });
    a.lathe([[0.0535, 0.018], [0.0535, 0.205], [0.048, 0.222], [0.043, 0.23]], [0, 0, 0], 0x7c2b2b, 22, { smooth: 60, isOpen: true });
    for (const z of [0.045, 0.052, 0.18]) a.lathe([[0.0539, z], [0.0539, z + 0.004]], [0, 0, 0], ENAMEL, 22, { isOpen: true });
    a.lathe([[0.046, 0.228], [0.049, 0.232], [0.048, 0.29], [0.045, 0.298], [0, 0.3]], [0, 0, 0], STEEL, 22, { smooth: 50 });
    a.lathe([[0.0485, 0.24], [0.0505, 0.243], [0.0485, 0.246]], [0, 0, 0], STEEL, 22, { isOpen: true, smooth: 60 });
    a.tube([[0.047, 0, 0.28], [0.072, 0, 0.278], [0.08, 0, 0.264], [0.072, 0, 0.25], [0.048, 0, 0.248]], 0.0045, STEEL, 6);
    print(a, "1", 0.05, [0, -0.0545, 0.115], ENAMEL, [0, 0, 0], 0.006);
    return a;
  },
  cake: () => {
    const a = new Carver(5254, 0.1);
    a.cylinder(0.16, 0.012, [0, 0, 0], ENAMEL, 0.004, 20);
    a.plate([[0, 0], ...Array.from({ length: 13 }, (_, i): readonly [number, number] => [Math.cos(0.6 + i * 0.4) * 0.13, Math.sin(0.6 + i * 0.4) * 0.13])], 0.09, [0, 0, 0.012], 0xd9a36a);
    a.plate([[0, 0], ...Array.from({ length: 13 }, (_, i): readonly [number, number] => [Math.cos(0.6 + i * 0.4) * 0.133, Math.sin(0.6 + i * 0.4) * 0.133])], 0.02, [0, 0, 0.102], 0xf3e6d2);
    return a;
  },
  tea_table: () => {
    const a = new Carver(5260, 0.3);
    a.cylinder(0.36, 0.03, [0, 0, 0.72], WOOD, 0.01, 22);
    a.lathe([[0.2, 0], [0.04, 0.06], [0.03, 0.72]], [0, 0, 0], WOOD_DARK, 12);
    a.lathe([[0.06, 0], [0.1, 0.05], [0.08, 0.12], [0.02, 0.15]], [0.08, 0.02, 0.75], 0x557480, 14, { smooth: 60 });
    a.lathe([[0.02, 0], [0.04, 0.055]], [-0.14, -0.08, 0.75], ENAMEL, 10, { isOpen: true });
    return a;
  },
  chandelier: () => {
    const a = new Carver(5261, 0.3);
    a.tube([[0, 0, 0], [0, 0, -0.45]], 0.018, BRASS, 6);
    a.ring(0.3, 0.018, [0, 0, -0.45], BRASS, 22, 6);
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const [x, y] = [Math.cos(angle) * 0.3, Math.sin(angle) * 0.3];
      a.tube([[0, 0, -0.3], [x, y, -0.45]], 0.009, BRASS, 5);
      a.cylinder(0.016, 0.09, [x, y, -0.44], ENAMEL, 0, 8);
      a.ball(0.022, [x, y, -0.33], LAMP, 1, { glow: true, stretch: [0.8, 0.8, 1.6] });
    }
    return a;
  },
  model_table: () => {
    const a = new Carver(5270, 0.4);
    a.box([TABLE.long, TABLE.wide, 0.06], [0, 0, TABLE.high - 0.03], WOOD_DARK, 0.015);
    a.box([TABLE.long - 0.1, TABLE.wide - 0.1, 0.012], [0, 0, TABLE.high + 0.006], 0x2e3a26);
    for (const x of SIDES) for (const y of SIDES) a.lathe([[0.05, 0], [0.035, 0.1], [0.055, 0.6], [0.04, 0.8]], [x * (TABLE.long / 2 - 0.12), y * (TABLE.wide / 2 - 0.12), 0], WOOD, 10);
    for (const y of [-0.0195, 0.0195]) a.box([TABLE.long, 0.003, 0.004], [0, -0.22 + y, TABLE.high + 0.014], STEEL);
    for (let i = 0; i < 60; i += 1) a.quad(0.008, 0.062, [-TABLE.long / 2 + (i + 0.5) * (TABLE.long / 60), -0.22, TABLE.high + 0.0135], WOOD_DARK, { turn: [-UP, 0, 0] });
    return a;
  },
  moon_lamp: () => {
    const a = new Carver(5271, 0.2);
    for (let i = 0; i < 10; i += 1) a.ring(0.0185, 0.0035, [0, 0, 0.14 + i * 0.03], BRASS, 9, 4, i % 2 ? [UP, 0, 0] : [0, UP, 0]);
    a.lathe(Array.from({ length: 13 }, (_, i): readonly [number, number] => [Math.sin((i / 12) * Math.PI) * 0.075, 0.06 - Math.cos((i / 12) * Math.PI) * 0.075]), [0, 0, 0], 0xfff0cc, 28, { ...LIT, smooth: 90 });
    return a;
  },
  empty_box: () => {
    const a = new Carver(5272, 0.1);
    a.box([0.42, 0.16, 0.012], [0, 0, 0.006], 0x7a5c3a);
    for (const y of SIDES) a.box([0.42, 0.01, 0.12], [0, y * 0.075, 0.06], 0x8d6b44);
    for (const x of SIDES) a.box([0.01, 0.16, 0.12], [x * 0.205, 0, 0.06], 0x8d6b44);
    a.box([0.42, 0.16, 0.01], [0.05, 0.16, 0.075], 0x9a774d, 0, { turn: [1.0, 0, 0] });
    print(a, "4", 0.08, [0, -0.082, 0.06], INK, [0, 0, 0], 0.012);
    return a;
  },
  shelf: () => {
    const a = new Carver(5273, 0.3);
    a.box([1.5, 0.26, 0.03], [0, 0, 0], WOOD, 0.008);
    for (const x of [-0.6, 0.6]) a.tube([[x, 0.12, -0.2], [x, 0.1, -0.03], [x, -0.1, -0.02]], 0.012, BRASS, 6);
    return a;
  },
  cab: () => {
    const a = new Carver(5280, 0.4);
    a.box([4.4, INSIDE.wide, 0.08], [2.2, 0, -0.045], IRON);
    for (const side of SIDES) a.box([4.4, 0.1, INSIDE.high], [2.2, side * (half + 0.05), INSIDE.high / 2], 0x1d2a2a);
    a.box([4.4, INSIDE.wide, 0.08], [2.2, 0, INSIDE.high + 0.04], 0x151c1c);
    a.box([0.1, INSIDE.wide, 1.0], [4.4, 0, 0.5], 0x1d2a2a);
    a.box([0.1, INSIDE.wide, 0.5], [4.4, 0, INSIDE.high - 0.25], 0x1d2a2a);
    for (const y of [-half, 0, half]) a.box([0.1, 0.12, 1.1], [4.4, y, 1.5], IRON, 0.02);
    a.box([0.6, 2.2, 0.95], [3.95, 0, 0.475], 0x26302f, 0.04);
    a.box([0.62, 2.24, 0.05], [3.93, 0, 0.97], BRASS, 0.015);
    for (let i = 0; i < 5; i += 1) {
      a.lathe([[0.13, 0], [0.13, 0.03], [0.11, 0.035]], [3.95, -0.8 + i * 0.4, 1.13], BRASS, 14, { turn: [0, -UP + 0.5, 0] });
      a.cylinder(0.108, 0.004, [3.925, -0.8 + i * 0.4, 1.145], 0xffd9a0, 0, 14, { turn: [0, -UP + 0.5, 0], ...LIT });
    }
    a.cylinder(0.24, 0.1, [2.9, 0, 0.62], PLUSH, 0.03, 20);
    a.cylinder(0.05, 0.6, [2.9, 0, 0], IRON, 0.01, 10);
    a.box([0.08, 0.5, 0.55], [2.66, 0, 1.0], PLUSH, 0.03);
    a.tube([[1.4, half - 0.02, 1.85], [1.4, half - 0.12, 1.85], [1.4, half - 0.14, 1.92]], 0.014, BRASS, 6);
    a.ring(0.075, 0.012, [3.75, -0.95, 1.0], BRASS, 14, 6);
    return a;
  },
  brake: () => {
    const a = new Carver(5281, 0.2);
    a.lathe([[0.085, 0], [0.085, 0.012], [0.06, 0.02], [0.05, 0.05], [0.05, 0.105], [0.04, 0.12], [0, 0.125]], [0, 0, 0], BRASS, 18, { smooth: 40 });
    for (let i = 0; i < 6; i += 1) a.cylinder(0.008, 0.006, [Math.cos(i * 1.047) * 0.072, Math.sin(i * 1.047) * 0.072, 0.012], STEEL, 0, 6);
    a.tube([[0, 0, 0.1], [0, 0, 0.24], [-0.015, 0, 0.3], [-0.06, 0, 0.345], [-0.16, 0, 0.385], [-0.24, 0, 0.41]], 0.014, STEEL, 10);
    a.cylinder(0.021, 0.02, [0, 0, 0.155], BRASS, 0.004, 14);
    a.lathe([[0.012, 0], [0.022, 0.01], [0.024, 0.05], [0.018, 0.085], [0.024, 0.115], [0.016, 0.135], [0, 0.14]], [-0.225, 0, 0.405], 0x9b2a25, 18, { smooth: 60, turn: [0, -UP + 0.3, 0] });
    a.box([0.014, 0.13, 0.05], [-0.052, 0, 0.075], ENAMEL, 0.003);
    print(a, "STOP TIME", 0.018, [-0.0598, 0, 0.075], 0x9b2a25, [0, 0, -UP], 0.0035);
    return a;
  },
  uniform_cap: () => {
    const a = new Carver(5282, 0.1);
    const oval = [1, 1.1, 1] as const;
    a.lathe([[0.1, 0.002], [0.103, 0.045], [0.112, 0.055], [0.145, 0.088], [0.148, 0.1], [0.138, 0.112], [0.06, 0.122], [0, 0.124]], [0, 0, 0], 0x1f2940, 26, { smooth: 60, stretch: oval });
    a.lathe([[0.1045, 0.004], [0.106, 0.04]], [0, 0, 0], PLUSH, 26, { isOpen: true, stretch: oval });
    a.lathe([[0.146, 0.092], [0.1505, 0.096], [0.146, 0.1]], [0, 0, 0], PLUSH, 26, { isOpen: true, stretch: oval });
    const brim = (share: number, lift: number) => Array.from({ length: 11 }, (_, i): Vec => {
      const angle = Math.PI * (1.17 + (i / 10) * 0.66);
      const far = 0.102 + share * 0.062 * Math.sin((i / 10) * Math.PI) ** 0.6;
      return [Math.cos(angle) * far, Math.sin(angle) * far * 1.1, 0.012 + lift - share * 0.03];
    });
    a.sheet([brim(0, 0), brim(0.6, 0.004), brim(1, 0)], [0, -0.1, -3], () => ({ color: INK }), 180);
    a.sheet([brim(0, -0.004), brim(1, -0.004)], [0, -0.1, 3], () => ({ color: WOOD_DARK }), 180);
    a.tube(Array.from({ length: 11 }, (_, i): Vec => [Math.cos(Math.PI * (1.12 + i * 0.076)) * 0.109, Math.sin(Math.PI * (1.12 + i * 0.076)) * 0.121, 0.018 - Math.sin((i / 10) * Math.PI) * 0.004]), 0.0032, BRASS, 6);
    for (const side of SIDES) a.ball(0.007, [side * 0.102, -0.045, 0.02], BRASS, 1);
    a.cylinder(0.022, 0.005, [0, -0.128, 0.064], BRASS, 0.002, 18, { turn: [UP + 0.5, 0, 0] });
    print(a, "1", 0.026, [0, -0.1345, 0.067], INK, [0.5, 0, 0], 0.005);
    return a;
  },
  cab_key: () => {
    const a = new Carver(5283, 0.05);
    for (const [x, z] of [[-0.017, 0.082], [0.017, 0.082], [0, 0.108]] as const) a.ring(0.0165, 0.0036, [x, 0, z], BRASS, 16, 6, [UP, 0, 0]);
    a.lathe([[0.005, 0], [0.005, 0.082], [0.009, 0.084], [0.009, 0.09], [0.006, 0.092], [0.006, 0.098]], [0, 0, -0.03], BRASS, 10, { smooth: 30 });
    a.box([0.026, 0.0045, 0.009], [0.014, 0, -0.024], BRASS, 0.001);
    a.box([0.018, 0.0045, 0.006], [0.01, 0, -0.012], BRASS, 0.001);
    a.box([0.026, 0.0045, 0.006], [0.014, 0, -0.003], BRASS, 0.001);
    a.tube([[0, 0, 0.122], [0.008, -0.004, 0.105], [0.026, -0.006, 0.06], [0.03, -0.006, 0.05]], 0.0012, PLUSH, 4);
    a.box([0.03, 0.002, 0.018], [0.034, -0.006, 0.041], ENAMEL, 0, { turn: [0, 0.2, 0] });
    print(a, "CAB", 0.009, [0.034, -0.0075, 0.041], INK, [0, 0.2, 0], 0.0016);
    return a;
  },
  streak: () => {
    const a = new Carver(5290, 0);
    a.box([1.4, 0.04, 0.09], [0, 0, 0], 0xffc27a, 0, LIT);
    return a;
  },
  tunnel: () => {
    const a = new Carver(5291, 0.5);
    for (const side of SIDES) {
      a.box([8, 0.2, 4.6], [0, side * 2.5, 1.2], 0x141312);
      for (const z of [0.4, 1.7, 2.9]) a.tube([[-4, side * 2.36, z], [0, side * 2.36, z - 0.09], [4, side * 2.36, z]], 0.035, 0x2a2622, 5);
      a.box([0.35, 0.26, 4.6], [0, side * 2.45, 1.2], 0x24211e, 0.03);
    }
    return a;
  },
  roof: () => {
    const a = new Carver(5292, 0.4);
    const rows = [-COACH.long / 2, COACH.long / 2].map((x) => Array.from({ length: 9 }, (_, i): Vec => [x, (i / 4 - 1) * 1.5, -((i / 4 - 1) ** 2) * 0.35]));
    a.sheet(rows, [0, 0, -9], (_, column) => ({ color: blend(0x4c585c, 0x343c41, (column % 2) * 0.6) }), 60);
    a.box([COACH.long, 0.5, 0.03], [0, 0, 0.02], WOOD_DARK, 0.008);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) a.lathe([[0.18, 0], [0.18, 0.1], [0.24, 0.16], [0, 0.24]], [x, 0.75, -0.08], IRON, 12);
    return a;
  },
} satisfies Recipes;
