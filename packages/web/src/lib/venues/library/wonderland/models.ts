import { allAiry } from "../airy.ts";
import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { BUSHES, GARDEN, HALL, LITTLE, POND, TABLE } from "./plan.ts";

const TAU = Math.PI * 2;
const { half, back, front, tall } = HALL;
const PAPER = 0x8c5f7d;
const PLASTER = 0xefe3cf;
const OAK = 0x7c5237;
const DOORS = [0x3f6d78, 0xa8503c, 0x587a4a, 0xc08a3e, 0x5b4f86] as const;
const BRASS = 0xd6a84f;
const FLAT = { turn: [-Math.PI / 2, 0, 0] } as const;
const FACING = { turn: [Math.PI / 2, 0, 0] } as const;
const PAIR = [-1, 1] as const;
const INK = 0x241d1b;

function door(a: Carver, color: number): void {
  const [groove, light] = [blend(color, 0x201820, 0.35), blend(color, 0xffffff, 0.1)];
  a.box([0.72, 0.03, 1.96], [0, -0.012, 0.98], color, 0.006);
  for (const [x, up, high] of [[-0.17, 0.52, 0.66], [0.17, 0.52, 0.66], [-0.17, 1.42, 0.84], [0.17, 1.42, 0.84]] as const) {
    a.box([0.255, 0.006, high], [x, -0.029, up], groove);
    a.box([0.215, 0.022, high - 0.04], [x, -0.032, up], light, 0.014);
  }
  for (const s of PAIR) {
    a.box([0.085, 0.045, 2], [s * 0.405, -0.022, 1], PLASTER, 0.012);
    for (const x of [-0.018, 0.018]) a.tube([[s * 0.405 + x, -0.046, 0.18], [s * 0.405 + x, -0.046, 1.97]], 0.007, PLASTER, 6);
    a.box([0.105, 0.062, 0.17], [s * 0.405, -0.031, 0.085], PLASTER, 0.012);
    a.box([0.11, 0.062, 0.1], [s * 0.405, -0.031, 2.02], PLASTER, 0.012);
    a.lathe([[0, 0.012], [0.014, 0.012], [0.02, 0.004], [0.032, 0.007], [0.034, 0]], [s * 0.405, -0.062, 2.02], PLASTER, 14, { ...FACING, smooth: 50 });
  }
  a.box([0.72, 0.05, 0.09], [0, -0.025, 2.015], PLASTER, 0.012);
  a.box([0.98, 0.1, 0.035], [0, -0.05, 2.087], PLASTER, 0.012);
  for (const up of [0.28, 1.68]) {
    a.box([0.02, 0.012, 0.11], [-0.35, -0.032, up], BRASS, 0.003);
    a.tube([[-0.36, -0.04, up - 0.06], [-0.36, -0.04, up + 0.06]], 0.007, BRASS, 8);
  }
  a.plate([[-0.022, -0.09], [0.022, -0.09], [0.026, 0], [0.022, 0.09], [-0.022, 0.09], [-0.026, 0]], 0.005, [0.305, -0.027, 0.95], BRASS, 0.001, FACING);
  a.lathe([[0.018, 0], [0.01, 0.008], [0.01, 0.024], [0.026, 0.036], [0.03, 0.05], [0.022, 0.062], [0, 0.066]], [0.305, -0.032, 0.99], BRASS, 18, { ...FACING, smooth: 70 });
  a.cylinder(0.006, 0.002, [0.305, -0.032, 0.912], INK, 0, 10, FACING);
  a.box([0.005, 0.002, 0.016], [0.305, -0.033, 0.902], INK);
}

function lamp(a: Carver, y: number): void {
  a.lathe([[0.075, 0], [0.07, -0.02], [0.02, -0.035], [0, -0.035]], [0, y, tall], BRASS, 20, { smooth: 60 });
  for (let i = 0; i < 9; i += 1) a.ring(0.014, 0.0035, [0, y, tall - 0.055 - i * 0.026], BRASS, 10, 5, i % 2 ? [Math.PI / 2, 0, 0] : [0, Math.PI / 2, 0]);
  a.lathe([[0.012, 0.3], [0.02, 0.29], [0.024, 0.26], [0.05, 0.245], [0.055, 0.225], [0.1, 0.2], [0.165, 0.12], [0.185, 0.04], [0.18, 0.02], [0.186, 0.012], [0.176, 0.008], [0.168, 0.04], [0.15, 0.11], [0.09, 0.18]], [0, y, tall - 0.6], BRASS, 30, { isOpen: true, smooth: 60 });
  a.ball(0.075, [0, y, tall - 0.54], 0xffdf9e, 3, { glow: true, smooth: 80 });
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * TAU;
    const at: Vec = [Math.cos(angle) * 0.178, y + Math.sin(angle) * 0.178, tall - 0.615];
    a.ball(0.008, at, 0xdff1f2, 1, { stretch: [1, 1, 2.1], smooth: 80 });
  }
}

function hall(): Carver {
  const a = new Carver(1801, 0.5);
  const [columns, lines] = [10, 18];
  const [wide, deep] = [(half * 2) / columns, (front - back) / lines];
  for (let i = 0; i < columns; i += 1) for (let j = 0; j < lines; j += 1) a.quad(wide, deep, [-half + (i + 0.5) * wide, -front + (j + 0.5) * deep, 0], (i + j) % 2 ? 0x2f3140 : 0xe9dcc4, FLAT);
  a.quad(half * 2, front - back, [0, -(front + back) / 2, tall], PLASTER, { turn: [Math.PI / 2, 0, 0] });
  const wall = (long: number, at: Vec, turn: number, doors: readonly number[], first: number, from = -long / 2, to = long / 2) => a.at(at, [0, 0, turn], () => {
    a.quad(to - from, tall, [(from + to) / 2, 0, tall / 2], PAPER);
    for (let x = from + 0.125; x < to; x += 0.25) a.quad(0.09, tall, [x, -0.003, tall / 2], blend(PAPER, 0xd7a9b8, 0.35));
    a.box([to - from, 0.03, 0.17], [(from + to) / 2, -0.015, 0.085], OAK, 0.012);
    a.box([to - from, 0.022, 0.05], [(from + to) / 2, -0.011, tall - 0.42], PLASTER, 0.01);
    a.box([to - from, 0.09, 0.1], [(from + to) / 2, -0.045, tall - 0.05], PLASTER, 0.03);
    doors.forEach((x, i) => a.at([x, 0, 0], [0, 0, 0], () => door(a, DOORS[(i + first) % DOORS.length]!)));
  });
  wall(half * 2, [0, -front, 0], Math.PI, [-1.4, 0, 1.4], 0);
  for (const side of [-1, 1]) wall(front - back, [side * half, -(front + back) / 2, 0], side > 0 ? -Math.PI / 2 : Math.PI / 2, [-3.6, -2.1, -0.6, 0.9, 2.4, 3.9], side > 0 ? 1 : 3);
  const [left, right] = [LITTLE.x - LITTLE.half, LITTLE.x + LITTLE.half];
  wall(half * 2, [0, -back, 0], 0, [-1.4, 0], 2, -half, left);
  wall(half * 2, [0, -back, 0], 0, [], 0, right, half);
  a.quad(right - left, tall - LITTLE.tall, [LITTLE.x, -back, (tall + LITTLE.tall) / 2], PAPER);
  for (let i = 0; i < 5; i += 1) lamp(a, -front + 1 + i * 1.8);
  return a;
}

function table(): Carver {
  const a = new Carver(1802, 0);
  const { radius, top } = TABLE;
  a.ring(radius, 0.014, [0, 0, top - 0.012], 0xcfe6ea, 36, 6);
  a.ring(radius * 0.62, 0.004, [0, 0, top - 0.008], 0xe6f4f5, 28, 4);
  for (let i = 0; i < 5; i += 1) a.quad(0.012, 0.2 + i * 0.03, [-0.2 + i * 0.09, 0.05, top - 0.004], 0xffffff, { glow: true, turn: [-Math.PI / 2, 0, 0.6] });
  for (let leg = 0; leg < 3; leg += 1) {
    const angle = Math.PI / 2 + (leg / 3) * TAU;
    const at = (reach: number, up: number): Vec => [Math.cos(angle) * reach, Math.sin(angle) * reach, up];
    a.tube([at(0.29, 0), at(0.2, 0.22), at(0.17, 0.5), at(radius - 0.02, top - 0.02)], 0.017, 0xbcd9de, 8);
    a.ball(0.03, at(0.29, 0.02), 0xbcd9de, 2);
  }
  return a;
}

function key(): Carver {
  const a = new Carver(1803, 0);
  a.ring(0.016, 0.004, [0, 0, 0.004], BRASS, 14, 6);
  a.tube([[0.018, 0, 0.004], [0.066, 0, 0.004]], 0.0036, BRASS, 6);
  for (const x of [0.052, 0.062]) a.box([0.004, 0.014, 0.004], [x, 0.009, 0.004], BRASS);
  return a;
}

function label(a: Carver, first: string, second: string, at: Vec, size: number): void {
  a.box([size * 3.4, 0.002, size * 3], at, 0xfaf1d8, 0.0008);
  a.write(first, size * 0.8, [at[0], at[1] - 0.0022, at[2] + size * 0.65], 0x33241c, [0, 0, 0], size * 0.07);
  a.write(second, size * 0.8, [at[0], at[1] - 0.0022, at[2] - size * 0.65], 0x33241c, [0, 0, 0], size * 0.07);
}

function bottle(): Carver {
  const a = new Carver(1804, 0);
  a.lathe([[0.03, 0], [0.036, 0.008], [0.036, 0.082], [0.013, 0.112], [0.013, 0.142], [0.018, 0.146]], [0, 0, 0], 0x5aa39a, 16, { smooth: 50 });
  a.lathe([[0.011, 0.14], [0.013, 0.168], [0, 0.17]], [0, 0, 0], 0xb98c5a, 10);
  label(a, "DRINK", "ME", [0, -0.0375, 0.046], 0.014);
  return a;
}

function cake(): Carver {
  const a = new Carver(1805, 0);
  a.box([0.13, 0.1, 0.012], [0, 0, 0.006], 0xcfe6ea, 0.003);
  for (const x of [-0.062, 0.062]) for (const y of [-0.047, 0.047]) a.box([0.005, 0.005, 0.082], [x, y, 0.045], 0xcfe6ea);
  a.cylinder(0.036, 0.034, [0, 0, 0.012], 0xd9a55c, 0.006, 16);
  a.cylinder(0.037, 0.01, [0, 0, 0.044], 0xf6ead3, 0.004, 16);
  for (let i = 0; i < 7; i += 1) a.ball(0.0038, [Math.cos((i / 7) * TAU) * 0.024, Math.sin((i / 7) * TAU) * 0.024, 0.055], 0x4a2538, 1);
  label(a, "EAT", "ME", [0, -0.05, 0.1], 0.013);
  return a;
}

function curtain(): Carver {
  const a = new Carver(1806, 0.2);
  const rows = Array.from({ length: 4 }, (_, row): Vec[] => Array.from({ length: 29 }, (__, i): Vec => [(i / 28 - 0.5) * 0.62, -0.03 + 0.014 * Math.sin((i / 28) * TAU * 5), 0.012 + (row / 3) * 0.52]));
  a.sheet(rows, [0, 40, 0], (row, column) => ({ color: blend(0x3f7a5e, 0x1f4a3a, ((column % 5) + row * 0.5) / 8) }), 70);
  a.tube([[-0.36, -0.03, 0.54], [0.36, -0.03, 0.54]], 0.008, BRASS, 6);
  return a;
}

function littleDoor(): Carver {
  const a = new Carver(1807, 0);
  const wide = LITTLE.half * 2;
  a.box([wide, 0.018, LITTLE.tall], [wide / 2, 0, LITTLE.tall / 2], 0x5b8f63, 0.004);
  for (const up of [0.11, 0.29]) {
    a.box([wide * 0.7, 0.003, 0.15], [wide / 2, -0.01, up], 0x315a3c);
    a.box([wide * 0.6, 0.009, 0.125], [wide / 2, -0.012, up], 0x68a071, 0.005);
  }
  for (const up of [0.06, 0.34]) a.tube([[0.03, -0.012, up], [wide * 0.3, -0.012, up], [wide * 0.36, -0.012, up + 0.014], [wide * 0.4, -0.012, up]], 0.0035, BRASS, 6);
  a.lathe([[0.008, 0], [0.005, 0.004], [0.005, 0.01], [0.011, 0.016], [0.011, 0.022], [0, 0.027]], [wide * 0.88, -0.009, 0.2], BRASS, 14, { ...FACING, smooth: 70 });
  a.box([0.016, 0.003, 0.034], [wide * 0.88, -0.0105, 0.158], BRASS, 0.001);
  a.cylinder(0.003, 0.002, [wide * 0.88, -0.012, 0.163], INK, 0, 8, FACING);
  return a;
}

function garden(): Carver {
  const a = new Carver(1808, 0.3);
  const cx = GARDEN.x;
  const [near, far] = [-GARDEN.front, -GARDEN.back];
  const [left, right] = [LITTLE.x - LITTLE.half, LITTLE.x + LITTLE.half];
  a.quad(right - left, LITTLE.deep, [cx, near - LITTLE.deep / 2, 0], 0x8b7a68, FLAT);
  for (const side of [-1, 1]) a.at([cx + side * LITTLE.half, near - LITTLE.deep / 2, LITTLE.tall / 2], [0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2], () => a.quad(LITTLE.deep, LITTLE.tall, [0, 0, 0], 0x9d8b77));
  a.quad(right - left, LITTLE.deep, [cx, near - LITTLE.deep / 2, LITTLE.tall], 0x8b7a68, { turn: [Math.PI / 2, 0, 0] });
  a.quad(9, 9, [cx, near + 4.5, -0.004], 0x78b04e, FLAT);
  a.quad(0.3, far - near, [cx, (near + far) / 2, 0], 0xe3cf9f, FLAT);
  a.quad(9, 2.6, [cx, near - 0.001, 1.3 + LITTLE.tall], 0xb9785a, { turn: [0, 0, Math.PI] });
  for (const side of [-1, 1]) a.quad(4.3, LITTLE.tall, [cx + side * (LITTLE.half + 2.15), near - 0.001, LITTLE.tall / 2], 0xb9785a, { turn: [0, 0, Math.PI] });
  for (const [x, y, long, turn] of [[cx, far, GARDEN.half * 2, 0], [cx - GARDEN.half, (near + far) / 2, far - near, 1], [cx + GARDEN.half, (near + far) / 2, far - near, 1]] as const) {
    for (let i = 0; i < 13; i += 1) {
      const along = ((i + 0.5) / 13 - 0.5) * long;
      a.ball(0.17 + a.random() * 0.05, turn ? [x, y + along, 0.16] : [x + along, y, 0.16], blend(0x3f8246, 0x67a552, a.random()), 2, { rough: 0.1, smooth: 80, stretch: [1, 1, 1.5] });
    }
  }
  a.at([POND.x, -POND.z, 0], [0, 0, 0], () => {
    a.lathe([[POND.radius, 0], [POND.radius, 0.06], [POND.radius - 0.04, 0.07], [POND.radius - 0.05, 0.03]], [0, 0, 0], 0xd9cdb6, 44, { smooth: 40, isOpen: true });
    a.lathe([[0, 0.045], [POND.radius - 0.045, 0.045]], [0, 0, 0], 0x62b6c8, 28, { isOpen: true });
    a.lathe([[0.05, 0], [0.03, 0.1], [0.12, 0.17], [0.13, 0.185], [0.02, 0.16], [0.02, 0.24], [0, 0.26]], [0, 0, 0], 0xd9cdb6, 16, { smooth: 60 });
    for (let i = 0; i < 9; i += 1) {
      const [x, y] = [Math.cos((i / 9) * TAU), Math.sin((i / 9) * TAU)];
      a.tube([[0, 0, 0.25], [x * 0.09, y * 0.09, 0.31], [x * 0.2, y * 0.2, 0.2], [x * 0.25, y * 0.25, 0.05]], 0.005, 0xdff3f7, 4, { glow: true });
    }
  });
  for (let i = 0; i < 46; i += 1) {
    const side = i % 2 ? 1 : -1;
    const [x, y, high] = [cx + side * (0.34 + a.random() * 0.98), near + 0.25 + a.random() * (far - near - 0.45), 0.12 + a.random() * 0.24];
    if (Math.hypot(x - POND.x, y + POND.z) < POND.radius + 0.08 || BUSHES.some(([bx, bz]) => Math.hypot(x - bx, y + bz) < 0.24)) continue;
    const color = [0xf0c94b, 0xe07a5f, 0xb48ad6, 0xf5f0e4, 0xec8fb0][i % 5]!;
    a.tube([[x, y, 0], [x + 0.012, y, high * 0.6], [x, y, high]], 0.005, 0x4e8f3f, 5);
    a.leaf(0.13, 0.04, [x, y, 0.02], [0.6, 0, a.random() * TAU], 0x6ab04c, 0x3f7d3d, 0.02);
    for (let petal = 0; petal < 6; petal += 1) a.ball(0.024, [x + Math.cos((petal / 6) * TAU) * 0.03, y + Math.sin((petal / 6) * TAU) * 0.03, high], color, 1, { stretch: [1, 1, 0.45] });
    a.ball(0.018, [x, y, high + 0.006], 0xf7dc6f, 1);
  }
  for (const [x, z] of BUSHES) {
    a.tube([[x, -z, 0], [x + 0.01, -z, 0.14], [x, -z, 0.26]], 0.013, 0x6d4c38, 7);
    for (const [dx, dy, up, size] of [[0, 0, 0.33, 0.15], [0.12, -0.05, 0.25, 0.11], [-0.12, 0.03, 0.26, 0.11]] as const) a.ball(size, [x + dx, -z + dy + 0.06, up], blend(0x2f6f3f, 0x4c9150, a.random()), 2, { rough: 0.12, smooth: 80 });
  }
  a.at([cx - 0.62, near + 1.15, 0], [0, 0, 0], () => {
    a.lathe([[0.035, 0], [0.028, 0.05], [0.032, 0.085]], [0, 0, 0], 0xf3e7cf, 12, { smooth: 60 });
    a.lathe([[0.035, 0.078], [0.1, 0.07], [0.098, 0.09], [0.06, 0.108], [0, 0.114]], [0, 0, 0], 0xc8473c, 18, { smooth: 60 });
    for (let i = 0; i < 7; i += 1) a.ball(0.011, [Math.cos(i * 0.9) * 0.07, Math.sin(i * 0.9) * 0.07, 0.102], 0xfaf2df, 1, { stretch: [1, 1, 0.35] });
  });
  return a;
}

function rose(): Carver {
  const a = new Carver(1809, 0);
  const petal = 0xffffff;
  for (let ring = 0; ring < 3; ring += 1) {
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * TAU + ring * 0.6;
      const reach = 0.034 - ring * 0.012;
      a.ball(0.024 - ring * 0.005, [Math.cos(angle) * reach, -0.006 - ring * 0.011, Math.sin(angle) * reach], petal, 1, { paint: true, stretch: [1, 0.6, 1] });
    }
  }
  return a;
}

export const MODELS = allAiry({ wonder_hall: hall, wonder_table: table, wonder_key: key, wonder_bottle: bottle, wonder_cake: cake, wonder_curtain: curtain, wonder_door: littleDoor, wonder_garden: garden, wonder_rose: rose });
