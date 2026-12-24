import { Carver } from "../../world/carver.ts";
import { blend, mix, type Vec } from "../../world/sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { CLAY_TONES } from "./glazes.ts";
import { INK, KRAFT, PLASTER, SAGE, SLIP, TWINE } from "./palette.ts";
import { PLATFORM } from "./sizes.ts";

const GLAZED = { code: 230 } as const;
export const RED = 0xb23a32;
const [BARK, HEARTWOOD, SAPWOOD, STONEWARE] = [0x6a4a37, 0xb98555, 0xe0bd8c, 0xe2dccf] as const;
const SACKS = [0xa9654a, 0xcfc6ba, 0x7c5648] as const;

type Draw = (a: Carver) => void;
export const carve = (seed: number, reach: number, draw: Draw) => () => {
  const a = new Carver(seed, reach);
  draw(a);
  return a;
};

export function pillow(a: Carver, [w, d, h]: Vec, at: Vec, color: number, turn: number): void {
  const [rows, columns, squareness, phase] = [8, 16, 0.45, a.random() * 9];
  const bulge = (value: number) => Math.sign(value) * Math.abs(value) ** squareness;
  a.at(at, [0, 0, turn], () => a.sheet(Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, column): Vec => {
    const [lift, around] = [(row / rows - 0.5) * Math.PI, (column / columns) * TAU];
    const crumple = 1 + 0.025 * Math.sin(around * 5 + phase) * Math.cos(lift * 3 + phase);
    const flat = bulge(Math.cos(lift)) * crumple;
    return [bulge(Math.cos(around)) * flat * (w / 2), bulge(Math.sin(around)) * flat * (d / 2), bulge(Math.sin(lift)) * crumple * (h / 2)];
  })), [0, 0, 0], () => ({ color, code: GLAZED.code }), 60));
}

export function printLines(a: Carver, w: number, h: number, at: Vec, turn: Vec, lines: number): void {
  a.at(at, turn, () => {
    a.box([w, 0.003, h], [0, 0, 0], CREAM, 0.001);
    for (let i = 0; i < lines; i += 1) {
      const long = w * (i === 0 ? 0.62 : 0.5 + a.random() * 0.3);
      a.box([long, 0.001, i === 0 ? h * 0.2 : h * 0.07], [(long - w * 0.82) / 2, -0.002, h * (0.28 - (i / lines) * 0.68)], INK);
    }
  });
}

function claySack(a: Carver, x: number, row: number): void {
  const [color, turn, z] = [SACKS[Math.floor(a.random() * SACKS.length)]!, (a.random() - 0.5) * 0.12, 0.2 + row * 0.185];
  const y = (a.random() - 0.5) * 0.04;
  pillow(a, [0.35, 0.56, 0.21], [x, y, z], color, turn);
  a.at([x, y - 0.27, z], [UP, 0, turn], () => {
    a.lathe([[0.1, -0.02], [0.045, 0.03], [0.02, 0.055], [0.03, 0.09], [0.042, 0.12]], [0, 0, 0], blend(color, PLASTER, 0.18), 12, { ...GLAZED, isOpen: true, smooth: 40 });
    a.ring(0.022, 0.005, [0, 0, 0.056], RED, 10, 4);
  });
  if (row === 2) printLines(a, 0.2, 0.15, [x, y, z + 0.108], [-UP, 0, turn], 4);
}

function log(a: Carver, [x, y, z]: Vec, radius: number): void {
  const [sides, long, phase] = [10, 0.36, a.random() * TAU];
  const around = (reach: number, deep: number): Vec[] => Array.from({ length: sides + 1 }, (_, side) => {
    const turn = (side / sides) * TAU;
    const knobbly = reach * (1 + 0.05 * Math.sin(turn * 3 + phase));
    return [x + Math.cos(turn) * knobbly, y + deep, z + Math.sin(turn) * knobbly];
  });
  const bark = blend(BARK, 0x8f7358, a.random() * 0.7);
  a.sheet([around(radius, -long / 2), around(radius, long / 2)], [x, y, z], (_, side) => ({ color: blend(bark, INK, side % 3 === 0 ? 0.28 : 0) }), 20);
  const front = -long / 2;
  a.sheet([1, 0.86, 0.5, 0.01].map((share) => around(radius * share, front)), [x, y + 1, z], (ring) => ({ color: [bark, SAPWOOD, blend(SAPWOOD, HEARTWOOD, 0.8)][ring]! }));
  a.quad(radius * 1.1, 0.004, [x + radius * 0.2, y + front - 0.001, z], blend(HEARTWOOD, INK, 0.5), { turn: [0, phase, 0] });
}

export function bolt(a: Carver, radius: number, high: number, at: Vec, turn: Vec, color = STEEL): void {
  a.lathe([[radius, 0], [radius, high], [0, high]], at, color, 6, { turn, isOpen: true });
}

function bolts(a: Carver, count: number, radius: number, [x, y, z]: Vec): void {
  for (let i = 0; i < count; i += 1) bolt(a, 0.011, 0.012, [x, y + Math.cos((i / count) * TAU) * radius, z + Math.sin((i / count) * TAU) * radius], [0, UP, 0]);
}

function tap(a: Carver, x: number, color: number): void {
  a.lathe([[0.022, 0], [0.022, 0.012], [0.012, 0.02], [0.012, 0.05], [0.017, 0.056], [0.017, 0.07], [0.006, 0.078]], [x, 0.265, 0.99], BRASS, 12, { smooth: 40 });
  for (const turn of [0.5, 0.5 + UP]) a.tube([[x - Math.cos(turn) * 0.04, 0.265 - Math.sin(turn) * 0.04, 1.052], [x + Math.cos(turn) * 0.04, 0.265 + Math.sin(turn) * 0.04, 1.052]], 0.007, BRASS, 6);
  a.cylinder(0.01, 0.004, [x, 0.265, 1.068], color, 0.001, 10, GLAZED);
}

export function hungCloth(a: Carver, [x, y, z]: Vec, w: number, h: number, color: number): void {
  a.sheet(Array.from({ length: 8 }, (_, row) => Array.from({ length: 11 }, (__, column): Vec => {
    const [down, across] = [row / 7, column / 10 - 0.5];
    return [x + across * w * (1 - 0.12 * Math.sin(down * Math.PI)), y - 0.012 - Math.sin(column * 1.7) * 0.011 * (0.3 + down), z - down * h];
  })), [x, y + 1, z], (row) => ({ color: row === 5 ? blend(color, RED, 0.55) : color }), 60);
}

export const FURNITURE = {
  platform: carve(4200, 0, (a) => {
    const { width, depth, height } = PLATFORM;
    a.box([width - 0.06, depth - 0.06, height - 0.03], [0, 0, (height - 0.03) / 2], blend(WALNUT, INK, 0.3));
    const [boards, skirting] = [13, 9];
    for (let i = 0; i < boards; i += 1) {
      const [y, joint] = [((i + 0.5) / boards - 0.5) * depth, ((i * 0.37) % 1) * 0.5 - 0.25];
      const cut = joint * width;
      for (const [from, to] of [[-width / 2, cut], [cut, width / 2]] as const) {
        a.box([to - from - 0.004, depth / boards - 0.005, 0.03], [(from + to) / 2, y, height - 0.015], blend(OAK, WALNUT, a.random() * 0.3), 0.003);
        for (const x of [from + 0.03, to - 0.03]) a.quad(0.009, 0.009, [x, y, height + 0.0005], IRON, { turn: [-UP, 0, 0] });
      }
    }
    for (let i = 0; i < skirting; i += 1) for (const side of SIDES) a.box([width / skirting - 0.004, 0.02, height - 0.045], [((i + 0.5) / skirting - 0.5) * width, side * (depth / 2 - 0.02), (height - 0.045) / 2 + 0.008], blend(OAK, WALNUT, 0.45 + a.random() * 0.25), 0.004);
  }),
  platform_step: carve(4218, 0.1, (a) => {
    const { step: { width, tread }, height } = PLATFORM;
    const top = height / 2;
    for (const side of SIDES) a.box([width + 0.02, tread / 2 - 0.004, 0.028], [0, (side * tread) / 4, top - 0.014], blend(OAK, WALNUT, a.random() * 0.25), 0.007);
    for (const x of [-1, 0, 1]) {
      a.box([0.035, tread - 0.05, top - 0.028], [x * (width / 2 - 0.05), 0, (top - 0.028) / 2], WALNUT, 0.004);
      for (const side of SIDES) a.quad(0.01, 0.01, [x * (width / 2 - 0.05), side * tread * 0.25, top + 0.0005], IRON, { turn: [-UP, 0, 0] });
    }
    a.box([width - 0.06, 0.016, top - 0.04], [0, -tread / 2 + 0.03, (top - 0.03) / 2], blend(OAK, WALNUT, 0.6), 0.003);
  }),
  clay_store: carve(4208, 0.35, (a) => {
    for (const x of [-0.46, 0, 0.46]) a.box([0.09, 0.72, 0.06], [x, 0, 0.03], WALNUT, 0.006);
    for (let i = 0; i < 6; i += 1) {
      const y = (i / 5 - 0.5) * 0.62;
      a.box([1.12, 0.095, 0.022], [0, y, 0.071], blend(OAK, WALNUT, a.random() * 0.4), 0.004);
      for (const x of [-0.46, 0, 0.46]) a.quad(0.01, 0.01, [x, y, 0.0825], IRON, { turn: [-UP, 0, 0] });
    }
    for (const [x, row] of [[-0.36, 0], [0, 0], [0.36, 0], [-0.18, 1], [0.18, 1], [0.02, 2]] as const) claySack(a, x, row);
  }),
  wood: carve(4213, 0.3, (a) => {
    for (const x of SIDES) {
      for (const y of [-0.13, 0.13]) a.tube([[x * 0.5, y, 0], [x * 0.5, y, 0.88], [x * 0.52, y, 0.93], [x * 0.55, y, 0.94]], 0.013, IRON, 7);
      for (const z of [0.05, 0.5]) a.box([0.012, 0.26, 0.03], [x * 0.5, 0, z], IRON, 0.003);
    }
    for (const y of [-0.13, 0.13]) a.box([1, 0.03, 0.012], [0, y, 0.026], IRON, 0.003);
    for (let row = 0; row < 5; row += 1) for (let i = 0; i < 6 - (row % 2); i += 1) log(a, [(i - (5 - (row % 2)) / 2) * 0.156, (a.random() - 0.5) * 0.03, 0.105 + row * 0.137], 0.067 + a.random() * 0.01);
  }),
  stool: carve(4214, 0.2, (a) => {
    a.lathe([[0, 0.428], [0.13, 0.428], [0.166, 0.438], [0.176, 0.455], [0.17, 0.472], [0.15, 0.478], [0.08, 0.467], [0, 0.462]], [0, 0, 0], OAK, 28, { smooth: 50 });
    for (const r of [0.05, 0.1]) a.ring(r, 0.0012, [0, 0, 0.4645 + r * 0.03], blend(OAK, WALNUT, 0.5), 26, 3);
    const legAt = (i: number, down: number): Vec => [Math.cos((i / 3) * TAU) * mix(0.1, 0.2, down), Math.sin((i / 3) * TAU) * mix(0.1, 0.2, down), mix(0.44, 0, down)];
    for (let i = 0; i < 3; i += 1) {
      a.tube([legAt(i, 0), legAt(i, 0.35)], 0.014, WALNUT, 9);
      a.tube([legAt(i, 0.35), legAt(i, 0.7)], 0.019, WALNUT, 9);
      a.tube([legAt(i, 0.7), legAt(i, 1)], 0.014, WALNUT, 9);
      a.tube([legAt(i, 0.6), legAt((i + 1) % 3, 0.6)], 0.009, blend(OAK, WALNUT, 0.4), 7);
    }
    for (const [x, y, size] of [[0.06, -0.05, 0.022], [-0.07, 0.03, 0.015], [0.02, 0.09, 0.011]] as const) a.cylinder(size, 0.001, [x, y, 0.467], SLIP, 0, 9);
  }),
  lamp: carve(4211, 0, (a) => {
    a.lathe([[0.056, 0], [0.056, -0.012], [0.04, -0.03], [0.012, -0.036]], [0, 0, 0], PLASTER, 20, { ...GLAZED, smooth: 45 });
    a.tube([[0, 0, -0.03], [0.004, 0, -0.45], [0, 0, -0.8]], 0.0055, INK, 6);
    a.lathe([[0.012, -0.78], [0.03, -0.79], [0.034, -0.83], [0.03, -0.86]], [0, 0, 0], BRASS, 16, { smooth: 40 });
    a.lathe([[0.176, -1.035], [0.172, -1.005], [0.15, -0.955], [0.105, -0.905], [0.055, -0.872], [0.032, -0.85]], [0, 0, 0], 0x2f4a5c, 30, { ...GLAZED, smooth: 60, isOpen: true });
    a.lathe([[0.17, -1.033], [0.166, -1.003], [0.144, -0.96], [0.1, -0.912], [0.03, -0.876]], [0, 0, 0], 0xf6e7cb, 30, { ...GLAZED, smooth: 60, isOpen: true });
    a.ring(0.174, 0.0045, [0, 0, -1.035], 0x22323e, 30, 6);
    a.lathe([[0, -1.03], [0.022, -1.022], [0.037, -0.995], [0.033, -0.965], [0.018, -0.93], [0.016, -0.89]], [0, 0, 0], 0xffe2a8, 16, { ...LIT, smooth: 60 });
  }),
  sink: carve(4209, 0.3, (a) => {
    for (const x of SIDES) {
      a.box([0.14, 0.5, 0.52], [x * 0.38, 0, 0.3], 0xb9b2a4, 0.014);
      a.box([0.18, 0.54, 0.05], [x * 0.38, 0, 0.025], 0xb9b2a4, 0.012);
    }
    a.box([1.02, 0.6, 0.1], [0, 0, 0.61], STONEWARE, 0.03);
    for (const [w, d, x, y] of [[1.02, 0.075, 0, -0.262], [1.02, 0.075, 0, 0.262], [0.075, 0.6, -0.472, 0], [0.075, 0.6, 0.472, 0]] as const) a.box([w, d, 0.26], [x, y, 0.76], STONEWARE, 0.024, GLAZED);
    a.box([0.88, 0.46, 0.008], [0, 0, 0.745], 0x9fb4b4, 0, GLAZED);
    a.ring(0.034, 0.005, [0.24, 0, 0.75], STEEL, 16, 5);
    a.box([1.02, 0.03, 0.05], [0, 0.29, 0.9], STONEWARE, 0.01, GLAZED);
    a.tube([[-0.13, 0.265, 0.98], [0.13, 0.265, 0.98]], 0.013, BRASS, 10);
    for (const x of SIDES) a.tube([[x * 0.13, 0.265, 0.87], [x * 0.13, 0.265, 0.99]], 0.013, BRASS, 10);
    a.tube([[0, 0.265, 0.98], [0, 0.265, 1.2], [0, 0.235, 1.265], [0, 0.17, 1.29], [0, 0.1, 1.265], [0, 0.075, 1.2]], 0.012, BRASS, 10);
    a.ring(0.013, 0.004, [0, 0.075, 1.2], BRASS, 12, 5);
    tap(a, -0.13, RED);
    tap(a, 0.13, 0x3d6a92);
    a.tube([[-0.42, -0.31, 0.83], [-0.42, -0.335, 0.83], [-0.16, -0.335, 0.83], [-0.16, -0.31, 0.83]], 0.007, BRASS, 7);
    hungCloth(a, [-0.29, -0.335, 0.84], 0.2, 0.36, 0xe8e2d2);
    a.tube([[0.24, 0, 0.56], [0.24, 0, 0.42], [0.24, 0.05, 0.36], [0.24, 0.12, 0.42], [0.24, 0.24, 0.42]], 0.024, STEEL, 9);
  }),
  counter: carve(4210, 0.35, (a) => {
    a.box([1.44, 0.44, 0.76], [0, 0.01, 0.47], blend(SAGE, INK, 0.1), 0.006);
    a.box([1.5, 0.5, 0.1], [0, 0, 0.05], blend(SAGE, INK, 0.25), 0.012);
    a.box([1.52, 0.52, 0.035], [0, 0, 0.115], SAGE, 0.012);
    along(4, 1.48, (x) => {
      for (const side of SIDES) a.box([0.045, 0.025, 0.7], [x + side * 0.15, -0.225, 0.48], SAGE, 0.006);
      for (const z of [0.165, 0.795]) a.box([0.27, 0.025, 0.07], [x, -0.225, z], SAGE, 0.006);
      a.box([0.2, 0.014, 0.48], [x, -0.217, 0.48], blend(SAGE, PLASTER, 0.12), 0.012);
    });
    for (let i = 0; i < 3; i += 1) a.box([1.62, 0.21, 0.045], [0, (i - 1) * 0.2125, 0.8775], blend(OAK, WALNUT, 0.05 + a.random() * 0.22), 0.01);
    a.box([1.58, 0.025, 0.03], [0, -0.27, 0.84], blend(OAK, WALNUT, 0.4), 0.01);
    for (const x of [-0.72, -0.03]) {
      a.box([0.022, 0.15, 0.03], [x, 0.16, 0.915], IRON, 0.005);
      a.box([0.022, 0.05, 0.13], [x, 0.16, 0.97], IRON, 0.008);
    }
    a.cylinder(0.075, 0.6, [-0.675, 0.16, 1.02], KRAFT, 0.004, 28, { turn: [0, UP, 0] });
    for (const side of SIDES) for (const r of [0.03, 0.048, 0.063]) a.ring(r, 0.0015, [-0.375 + side * 0.301, 0.16, 1.02], blend(KRAFT, INK, 0.35), 22, 3, [0, UP, 0]);
    a.box([0.68, 0.012, 0.03], [-0.375, 0.075, 1], STEEL, 0.003, { turn: [0.5, 0, 0] });
    a.sheet([[0.085, 1.02], [0.082, 0.94], [0.03, 0.905], [-0.12, 0.903], [-0.18, 0.905], [-0.2, 0.918]].map(([y, z]) => SIDES.map((x): Vec => [-0.375 + x * 0.29, y!, z!])), [-0.375, 0.1, 0], () => ({ color: blend(KRAFT, PLASTER, 0.12) }), 60);
    for (let i = 0; i < 9; i += 1) a.ring(0.045 - Math.abs(i - 4) * 0.0025, 0.0075, [0.15, 0.12, 0.952], blend(TWINE, WALNUT, a.random() * 0.25), 16, 4, [i * 0.7, i * 1.1, 0]);
    a.tube([[0.15, 0.07, 0.94], [0.2, -0.05, 0.903], [0.1, -0.14, 0.903], [-0.03, -0.12, 0.903]], 0.003, TWINE, 5);
    for (const [z, color] of [[0.904, 0x6d3f31], [0.946, 0x7d4a38]] as const) a.box([0.27, 0.19, 0.007], [0.55, -0.02, z], color, 0.003);
    a.box([0.255, 0.178, 0.034], [0.553, -0.02, 0.925], CREAM, 0.002);
    a.box([0.012, 0.19, 0.046], [0.416, -0.02, 0.925], 0x6d3f31, 0.005);
    printLines(a, 0.13, 0.05, [0.55, -0.02, 0.951], [-UP, 0, 0], 2);
    a.cylinder(0.0045, 0.15, [0.66, -0.13, 0.956], 0xd9a441, 0, 6, { turn: [UP, 0, 0.35] });
  }),
  pug_mill: carve(4207, 0.35, (a) => {
    const enamel = { ...GLAZED, smooth: 45 } as const;
    a.box([1, 0.42, 0.05], [-0.02, 0, 0.045], IRON, 0.012);
    for (const x of [-0.46, 0.42]) for (const y of SIDES) a.cylinder(0.028, 0.022, [x, y * 0.16, 0], INK, 0.004, 14);
    for (const x of [-0.42, 0.34]) {
      a.box([0.05, 0.3, 0.46], [x, 0, 0.29], IRON, 0.012, { taper: 0.8 });
      for (const y of SIDES) a.box([0.12, 0.03, 0.18], [x, y * 0.12, 0.15], IRON, 0.008);
    }
    a.lathe([[0.16, 0], [0.17, 0.012], [0.17, 0.96], [0.16, 0.975]], [-0.5, 0, 0.66], SAGE, 30, { ...enamel, turn: [0, UP, 0] });
    a.lathe([[0.17, 0], [0.13, 0.08], [0.1, 0.14], [0.1, 0.22], [0.088, 0.22]], [0.475, 0, 0.66], SAGE, 26, { ...enamel, turn: [0, UP, 0] });
    for (const x of [-0.49, -0.02, 0.455]) {
      a.cylinder(0.205, 0.024, [x, 0, 0.66], blend(SAGE, INK, 0.25), 0.005, 30, { ...enamel, turn: [0, UP, 0] });
      bolts(a, 8, 0.187, [x + 0.022, 0, 0.66]);
    }
    a.cylinder(0.084, 0.26, [0.69, 0, 0.66], CLAY_TONES.wet, 0.004, 24, { ...enamel, turn: [0, UP, 0] });
    a.box([0.26, 0.22, 0.14], [-0.24, 0, 0.86], SAGE, 0.012, GLAZED);
    const [hopperLow, hopperHigh] = [0.12, 0.2];
    const mouth = (half: number, z: number): Vec[] => [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => [-0.24 + x! * half, y! * half * 0.9, z]);
    a.sheet([mouth(hopperLow, 0.92), mouth(hopperHigh, 1.08), mouth(hopperHigh + 0.02, 1.085), mouth(hopperHigh + 0.018, 1.07)], [-0.24, 0, 0.9], () => ({ color: SAGE, code: GLAZED.code }));
    a.sheet([mouth(hopperHigh - 0.006, 1.08), mouth(hopperLow - 0.006, 0.93)], [-0.24, 0, 2], () => ({ color: blend(SAGE, INK, 0.3) }));
    pillow(a, [0.27, 0.24, 0.12], [-0.24, 0, 1.03], CLAY_TONES.wet, 0.3);
    a.lathe([[0.13, 0], [0.145, 0.015], [0.145, 0.25], [0.12, 0.28], [0.05, 0.285]], [-0.82, 0, 0.66], 0x3d5a78, 26, { ...enamel, turn: [0, UP, 0] });
    for (let i = 0; i < 12; i += 1) {
      const turn = (i / 12) * TAU;
      a.box([0.2, 0.008, 0.022], [-0.69, Math.cos(turn) * 0.15, 0.66 + Math.sin(turn) * 0.15], 0x35506b, 0.002, { turn: [turn - UP, 0, 0] });
    }
    a.box([0.13, 0.05, 0.17], [0.16, -0.2, 0.68], INK, 0.01);
    for (const [z, color] of [[0.73, 0x3f8f5a], [0.66, RED]] as const) a.cylinder(0.02, 0.016, [0.16, -0.225, z], color, 0.004, 14, { ...GLAZED, turn: [UP, 0, 0] });
    a.tube([[0.16, -0.2, 0.6], [0.16, -0.21, 0.42], [0.05, -0.19, 0.2], [-0.2, -0.2, 0.075], [-0.52, -0.22, 0.012]], 0.009, INK, 6);
    printLines(a, 0.15, 0.075, [-0.24, -0.176, 0.7], [0.2, 0, 0], 3);
    a.tube([[-0.36, -0.16, 0.95], [-0.36, -0.26, 1.02], [-0.36, -0.27, 1.22]], 0.012, STEEL, 9);
    a.ball(0.029, [-0.36, -0.27, 1.245], RED, 3, GLAZED);
    for (let i = 0; i < 4; i += 1) a.cylinder(0.013, 0.3, [0.76 + i * 0.045, -0.15, 0.553], STEEL, 0.002, 10, { turn: [-UP, 0, 0] });
    for (const y of SIDES) a.box([0.32, 0.02, 0.05], [0.82, y * 0.155, 0.553], IRON, 0.005);
  }),
  moulds: carve(4215, 0.3, (a) => {
    for (let i = 0; i < 5; i += 1) {
      const [x, wide] = [(a.random() - 0.5) * 0.02, 0.2 - (i % 2) * 0.012];
      a.lathe([[wide - 0.03, 0], [wide - 0.004, 0.004], [wide, 0.012], [wide, 0.024], [wide - 0.006, 0.03], [wide - 0.03, 0.03], [wide - 0.07, 0.017], [0, 0.012]], [x, 0, i * 0.032], blend(PLASTER, SLIP, 0.1 * (i % 3)), 28, { smooth: 50 });
    }
    a.at([0.36, 0.02, 0], [0, 0, 0.12], () => {
      for (const side of SIDES) {
        a.box([0.119, 0.2, 0.22], [side * 0.0605, 0, 0.11], PLASTER, 0.012);
        for (const y of SIDES) a.cylinder(0.008, 0.004, [side * 0.09, y * 0.07, 0.219], SLIP, 0, 8);
      }
      a.lathe([[0.03, 0.2205], [0.022, 0.217], [0.016, 0.2]], [0, 0, 0], blend(SLIP, INK, 0.3), 16, { smooth: 40, isOpen: true });
      for (const z of [0.06, 0.17]) for (const side of SIDES) {
        a.box([0.25, 0.004, 0.014], [0, side * 0.102, z], RED, 0.001);
        a.box([0.004, 0.208, 0.014], [side * 0.123, 0, z], RED, 0.001);
      }
    });
  }),
};
