import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { candle } from "../habit.ts";

const [WOOD, GRAIN, RUBBED, END, GAP, ENAMEL, SHINE, STEEL, RUBBER, KEY, LEGEND, PAPER, INK, RIBBON, TIN, LEATHER, FELT] = [
  0x4e3625, 0x3c291b, 0x755439, 0x33231a, 0x0b0806, 0x1f2624, 0x3a4643, 0x8b8f8c, 0x161617, 0xe6dcc2, 0x26221e, 0xe3dac0, 0x23211f, 0x5c1f1c, 0x7d837c, 0x3a241a, 0x2f4034,
] as const;

export const DESK = { wide: 1.04, deep: 0.6, high: 0.735, out: -0.48 } as const;
export const MACHINE: Vec = [0, DESK.out + 0.06, DESK.high];
export const CARRIAGE: Vec = [0, MACHINE[1] - 0.075, DESK.high + 0.148];
export const NUMBER = { side: DESK.wide / 2 + 0.012, up: 0.52, out: DESK.out, size: 0.1 } as const;

function board(a: Carver, size: Vec, at: Vec, bevel = 0.006): void {
  const long = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
  a.box(size, at, blend(WOOD, GRAIN, a.random() * 0.7), bevel);
  for (let i = 0; i < 3; i += 1) {
    const vein: [number, number, number] = [0.004, 0.004, 0.004];
    vein[long] = size[long] * (0.4 + a.random() * 0.45);
    const at2: [number, number, number] = [at[0], at[1], at[2]];
    const [first, second] = [0, 1, 2].filter((axis) => axis !== long) as [number, number];
    const thin = size[first]! < size[second]! ? first : second;
    const broad = thin === first ? second : first;
    at2[thin] = at[thin]! - size[thin]! / 2 + 0.0012;
    at2[broad] = at[broad]! + (a.random() - 0.5) * size[broad]! * 0.8;
    at2[long] = at[long]! + (a.random() - 0.5) * size[long]! * 0.3;
    a.box(vein, at2, GRAIN);
  }
}

function drawer(a: Carver, at: Vec, width: number, height: number, pulled: number): void {
  const [x, y, z] = at;
  a.box([width + 0.014, 0.01, height + 0.014], [x, y - 0.002, z], GAP);
  board(a, [width, 0.022, height], [x, y + 0.012 + pulled, z]);
  a.box([width - 0.05, 0.004, height - 0.04], [x, y + 0.0245 + pulled, z], RUBBED, 0.0015);
  a.tube([[x - 0.04, y + 0.024 + pulled, z + 0.008], [x - 0.036, y + 0.046 + pulled, z - 0.006], [x + 0.036, y + 0.046 + pulled, z - 0.006], [x + 0.04, y + 0.024 + pulled, z + 0.008]], 0.0045, BRASS, 6, { smooth: 80 });
  a.cylinder(0.008, 0.004, [x, y + 0.027 + pulled, z + height * 0.32], BRASS, 0.001, 10, { turn: [-UP, 0, 0] });
  if (pulled < 0.05) return;
  for (const side of SIDES) a.box([0.012, pulled, height * 0.7], [x + side * (width / 2 - 0.012), y + pulled / 2, z - 0.01], WOOD);
  for (let i = 0; i < 6; i += 1) a.box([width - 0.05, 0.004, height * (0.7 + a.random() * 0.2)], [x, y + 0.02 + i * (pulled / 7), z + 0.004], i % 3 ? PAPER : TIN, 0, { turn: [0.12, 0, 0] });
}

export type Habitude = "stamps" | "photograph" | "papers";

export function desk(a: Carver, habitude: Habitude): void {
  const { wide, deep, high, out } = DESK;
  a.at([0, out, 0], [0, 0, 0], () => {
    for (let i = 0; i < 3; i += 1) a.box([wide, deep / 3 - 0.003, 0.034], [0, ((i - 1) * deep) / 3, high - 0.017], blend(WOOD, i === 2 ? RUBBED : GRAIN, 0.2 + a.random() * 0.35), 0.006);
    for (let i = 0; i < 9; i += 1) a.box([wide * (0.15 + a.random() * 0.4), 0.003, 0.0012], [(a.random() - 0.5) * wide * 0.6, (a.random() - 0.5) * deep * 0.92, high], GRAIN);
    for (const side of SIDES) a.box([0.004, deep - 0.02, 0.026], [side * (wide / 2 + 0.0005), 0, high - 0.018], END);
    a.box([wide - 0.1, 0.02, 0.4], [0, -deep / 2 + 0.05, high - 0.24], GRAIN, 0.004);
    for (const x of [-0.24, 0, 0.24]) a.box([0.2, 0.006, 0.3], [x, -deep / 2 + 0.038, high - 0.24], WOOD, 0.003);
    for (const side of SIDES) {
      for (const y of [-1, 1]) board(a, [0.05, 0.05, high - 0.034], [side * (wide / 2 - 0.035), y * (deep / 2 - 0.035), (high - 0.034) / 2]);
      a.box([0.018, deep - 0.12, 0.46], [side * (wide / 2 - 0.03), 0, high - 0.28], WOOD, 0.003);
      a.box([0.008, deep - 0.2, 0.36], [side * (wide / 2 - 0.018), 0, high - 0.28], RUBBED, 0.003);
    }
    a.box([0.3, deep - 0.12, 0.44], [wide / 2 - 0.2, 0, high - 0.27], GRAIN);
    drawer(a, [wide / 2 - 0.2, deep / 2 - 0.05, high - 0.115], 0.28, 0.12, 0);
    drawer(a, [wide / 2 - 0.2, deep / 2 - 0.05, high - 0.255], 0.28, 0.12, habitude === "papers" ? 0.16 : 0);
    drawer(a, [wide / 2 - 0.2, deep / 2 - 0.05, high - 0.4], 0.28, 0.13, 0);
    a.lathe([[0.052, 0], [0.056, 0.004], [0.05, 0.01], [0.024, 0.012], [0.022, 0.03]], [0.42, -0.17, high], BRASS, 16, { smooth: 60 });
    a.ring(0.016, 0.0035, [0.482, -0.17, high + 0.016], BRASS, 10, 6, [UP, 0, 0]);
    candle(a, [0.42, -0.17, high + 0.024], 0.13);
    a.ball(0.018, [0.392, -0.15, high + 0.003], 0xe2d5b2, 1, { stretch: [1.4, 1, 0.3] });
    onTop(a, habitude, high);
  });
}

function onTop(a: Carver, habitude: Habitude, high: number): void {
  const pile = (x: number, y: number, count: number, turn: number) => {
    for (let i = 0; i < count; i += 1) a.box([0.15, 0.21, 0.0035], [x + (a.random() - 0.5) * 0.012, y + (a.random() - 0.5) * 0.012, high + 0.002 + i * 0.004], blend(PAPER, 0xc7bb9a, a.random() * 0.6), 0, { turn: [0, 0, turn + (a.random() - 0.5) * 0.12] });
    for (let line = 0; line < 7; line += 1) a.box([0.08 + a.random() * 0.03, 0.0035, 0.001], [x - 0.008, y + 0.07 - line * 0.02, high + 0.0025 + count * 0.004], INK, 0, { turn: [0, 0, turn] });
  };
  if (habitude === "stamps") {
    pile(-0.38, 0.1, 7, 0.1);
    a.box([0.1, 0.075, 0.016], [-0.36, -0.13, high + 0.008], TIN, 0.004);
    a.box([0.088, 0.063, 0.003], [-0.36, -0.13, high + 0.017], RIBBON);
    for (const [x, tilt] of [[-0.27, 0], [-0.225, 0.5]] as const) {
      a.box([0.04, 0.022, 0.014], [x, -0.14, high + 0.007], WOOD, 0.003);
      a.lathe([[0.006, 0], [0.005, 0.02], [0.013, 0.036], [0.015, 0.05], [0.009, 0.062], [0.0005, 0.065]], [x, -0.14, high + 0.014], RUBBED, 12, { smooth: 70, turn: [0, 0, tilt] });
    }
  } else if (habitude === "photograph") {
    pile(-0.39, 0.02, 3, -0.2);
    a.at([-0.36, -0.17, high + 0.004], [0, 0, 0.35], () => {
      a.box([0.14, 0.105, 0.01], [0, 0, 0.003], WOOD, 0.003);
      a.box([0.124, 0.09, 0.002], [0, 0, 0.0085], LEATHER);
      a.box([0.03, 0.075, 0.003], [0, -0.004, 0.011], LEATHER, 0.001, { turn: [0.1, 0, 0] });
      for (const x of SIDES) for (const y of SIDES) a.ball(0.0028, [x * 0.055, y * 0.038, 0.0095], BRASS, 1);
    });
    a.lathe([[0.034, 0], [0.036, 0.005], [0.036, 0.074], [0.038, 0.078], [0.034, 0.077], [0.033, 0.02], [0.0005, 0.018]], [-0.25, 0.17, high], TIN, 18, { smooth: 50 });
    a.tube([[-0.285, 0.17, high + 0.062], [-0.312, 0.17, high + 0.055], [-0.312, 0.17, high + 0.026], [-0.285, 0.17, high + 0.018]], 0.0045, TIN, 6, { smooth: 80 });
  } else {
    pile(-0.4, 0.1, 14, 0.04);
    pile(-0.3, -0.13, 5, 0.6);
    a.tube([[-0.42, 0.02, high + 0.064], [-0.34, 0.16, high + 0.064]], 0.0042, RIBBON, 6);
    for (const x of [-0.24, -0.198]) a.ring(0.017, 0.0016, [x, 0.17, high + 0.004], STEEL, 16, 4);
    a.tube([[-0.257, 0.17, high + 0.004], [-0.262, 0.23, high + 0.003]], 0.0014, STEEL, 4);
    a.tube([[-0.181, 0.17, high + 0.004], [-0.176, 0.23, high + 0.003]], 0.0014, STEEL, 4);
  }
}

export function machine(a: Carver): void {
  a.at(MACHINE, [0, 0, 0], () => {
    for (const x of SIDES) for (const y of [-0.14, 0.13]) a.cylinder(0.014, 0.012, [x * 0.135, y, 0], RUBBER, 0.003, 10);
    const cheek = [[-0.165, 0.012], [0.155, 0.012], [0.16, 0.03], [0.14, 0.05], [0.03, 0.082], [-0.02, 0.118], [-0.13, 0.128], [-0.165, 0.11]] as const;
    for (const side of SIDES) a.plate(cheek, 0.022, [side * 0.145 + 0.011, 0, 0], ENAMEL, 0.005, { turn: [UP, 0, UP] });
    a.box([0.27, 0.3, 0.02], [0, -0.005, 0.022], ENAMEL, 0.004);
    a.box([0.27, 0.13, 0.006], [0, 0.075, 0.046], GAP, 0, { turn: [-0.24, 0, 0] });
    for (let row = 0; row < 4; row += 1) for (let key = 0; key < 10; key += 1) {
      const [x, y, z] = [(key - 4.5) * 0.0255 + (row % 2) * 0.009 - 0.004, 0.128 - row * 0.0285, 0.05 + row * 0.0115];
      a.cylinder(0.0021, 0.018, [x, y, z - 0.014], STEEL, 0, 4);
      a.lathe([[0.0098, 0], [0.0104, 0.0028], [0.0092, 0.0044], [0.0005, 0.0034]], [x, y, z], STEEL, 9, { smooth: 50 });
      a.cylinder(0.0078, 0.0012, [x, y, z + 0.0036], KEY, 0, 9);
      a.box([0.0042, 0.0014, 0.0006], [x, y, z + 0.0051], LEGEND);
      if ((key + row) % 2) a.box([0.0013, 0.005, 0.0006], [x, y, z + 0.0051], LEGEND);
    }
    a.box([0.15, 0.016, 0.008], [0, 0.158, 0.046], RUBBER, 0.0035);
    a.lathe([[0.075, 0], [0.078, 0.006], [0.074, 0.013], [0.058, 0.014], [0.052, 0.002]], [0, -0.012, 0.094], ENAMEL, 26, { smooth: 45, isOpen: true, stretch: [1.25, 0.72, 1] });
    for (let i = 0; i < 17; i += 1) {
      const angle = ((i + 0.5) / 17) * Math.PI;
      a.tube([[Math.cos(angle) * 0.07, -0.02 + Math.sin(angle) * 0.034, 0.1], [Math.cos(angle) * 0.012, -0.05, 0.106]], 0.0013, STEEL, 4);
    }
    for (const side of SIDES) {
      a.cylinder(0.03, 0.012, [side * 0.094, -0.07, 0.122], ENAMEL, 0.003, 18);
      a.cylinder(0.0215, 0.003, [side * 0.094, -0.07, 0.134], RIBBON, 0, 16);
      a.cylinder(0.006, 0.009, [side * 0.094, -0.07, 0.135], STEEL, 0.001, 8);
      a.tube([[side * 0.07, -0.088, 0.13], [side * 0.012, -0.098, 0.142]], 0.0026, RIBBON, 4);
    }
    a.box([0.09, 0.002, 0.016], [0, 0.143, 0.036], BRASS, 0.0008, { turn: [-0.5, 0, 0] });
    a.box([0.3, 0.02, 0.012], [0, -0.135, 0.132], STEEL, 0.002);
  });
}

export function carriage(a: Carver): void {
  a.at([0, 0, 0], [0, UP, 0], () => a.cylinder(0.0185, 0.32, [0, 0, -0.16], RUBBER, 0.002, 18, { smooth: 50 }));
  for (const side of SIDES) {
    a.at([side * 0.163, 0, 0], [0, side * UP, 0], () => a.lathe([[0.007, 0], [0.017, 0.004], [0.0185, 0.01], [0.0185, 0.02], [0.015, 0.025], [0.0005, 0.026]], [0, 0, 0], RUBBER, 14, { smooth: 45 }));
    a.box([0.008, 0.052, 0.046], [side * 0.156, -0.008, -0.006], SHINE, 0.004);
  }
  a.box([0.33, 0.034, 0.008], [0, -0.028, -0.018], SHINE, 0.003);
  a.box([0.25, 0.004, 0.05], [0, -0.032, 0.018], ENAMEL, 0.002, { turn: [0.3, 0, 0] });
  a.tube([[-0.13, 0.012, 0.019], [0.13, 0.012, 0.019]], 0.0024, STEEL, 6);
  for (const x of [-0.07, 0.07]) a.cylinder(0.006, 0.014, [x - 0.007, 0.012, 0.02], RUBBER, 0, 8, { turn: [0, UP, 0] });
  a.tube([[-0.16, 0, 0.006], [-0.186, 0.03, 0.018], [-0.196, 0.066, 0.028]], 0.0034, STEEL, 6, { smooth: 80 });
  a.ball(0.007, [-0.197, 0.07, 0.029], STEEL, 1);
}

export function page(a: Carver): void {
  const rows = Array.from({ length: 9 }, (_, i): Vec[] => [-1, 1].map((side): Vec => [side * 0.104, -0.004 - (i / 8) ** 2 * 0.05, (i / 8) * 0.25]));
  a.sheet(rows, [0, 1, 0.1], () => ({ color: PAPER }));
  for (let line = 0; line < 10; line += 1) {
    let x = -0.082;
    const share = (0.022 + line * 0.0215) / 0.25;
    while (x < 0.072) {
      const word = 0.008 + a.random() * 0.02;
      a.quad(word, 0.0032, [x + word / 2, -0.0025 - share ** 2 * 0.05, share * 0.25], INK);
      x += word + 0.006;
    }
  }
}

export function digit(a: Carver, value: number): void {
  a.write(String(value), NUMBER.size, [0, 0, 0], GAP, [0, 0, 0], 0.0075);
  a.write(String(value), NUMBER.size, [0.002, 0.001, -0.002], RUBBED, [0, 0, 0], 0.0095);
}

export function sconce(a: Carver): void {
  a.ring(0.92, 0.035, [0, 0, 0], ENAMEL, 40, 7);
  a.ring(0.92, 0.02, [0, 0, 0.09], ENAMEL, 40, 6);
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * TAU;
    const [x, y] = [Math.cos(angle) * 0.92, Math.sin(angle) * 0.92];
    a.lathe([[0.02, 0], [0.075, 0.03], [0.08, 0.042], [0.03, 0.04]], [x, y, 0.09], BRASS, 12, { smooth: 60 });
    a.lathe([[0.03, 0], [0.027, 0.1 + (i % 3) * 0.05], [0.02, 0.11 + (i % 3) * 0.05]], [x, y, 0.12], 0xe2d5b2, 9, { smooth: 60 });
    a.lathe([[0.002, 0], [0.018, 0.03], [0.014, 0.07], [0.0005, 0.14]], [x, y, 0.235 + (i % 3) * 0.05], 0xffb35a, 8, { glow: true, smooth: 80 });
    if (i % 3 === 0) a.tube([[x * 0.78, y * 0.78, -0.3], [x, y, 0]], 0.022, ENAMEL, 6);
  }
}

export function cushion(a: Carver): void {
  a.box([0.42, 0.38, 0.03], [0, 0.04, 0.43], WOOD, 0.01);
  a.box([0.38, 0.34, 0.035], [0, 0.04, 0.46], FELT, 0.016);
}
