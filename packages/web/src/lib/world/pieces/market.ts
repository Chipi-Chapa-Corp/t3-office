import type { GoodKind } from "../../things/goodKinds.ts";
import type { Carver } from "../carver.ts";
import { PAINT } from "../paints.ts";
import { blend, type Vec } from "../sculptor.ts";
import { LEAVES, SIDES, STEEL, TAU, UP, WHITE } from "../shopJoinery.ts";
import { curved, GLOSSY, INK, PAPER, POLISHED, screw } from "./fittings.ts";

const { oak, walnut, lemon, orange } = PAINT;
const STEM = 0x5f4630;
const CREAMY = 0xf6e2b8;
const APPLE = [[0, -0.76], [0.2, -0.9], [0.52, -0.86], [0.84, -0.46], [0.98, 0.06], [0.93, 0.48], [0.7, 0.8], [0.38, 0.9], [0.14, 0.78], [0, 0.6]] as const;
const LEMON = [[0, -1.18], [0.12, -1.12], [0.2, -0.98], [0.56, -0.76], [0.84, -0.3], [0.86, 0.18], [0.66, 0.62], [0.3, 0.92], [0.14, 1.02], [0, 1.04]] as const;
const BUN = [[0, -0.62], [0.72, -0.62], [0.96, -0.42], [1.02, -0.12], [0.94, 0.22], [0.7, 0.5], [0.36, 0.64], [0, 0.68]] as const;

const swollen = (profile: readonly (readonly [number, number])[], radius: number) => profile.map(([r, z]) => [r * radius, z * radius] as const);

function fruit(a: Carver, radius: number, color: number): void {
  if (color === lemon) {
    a.lathe(swollen(LEMON, radius * 0.92), [0, 0, -radius * 0.14], color, 14, { ...GLOSSY, turn: [UP * 0.94, 0, a.random() * TAU], smooth: 70 });
    return;
  }
  const lean: Vec = [(a.random() - 0.5) * 0.7, (a.random() - 0.5) * 0.7, a.random() * TAU];
  a.at([0, 0, 0], lean, () => {
    if (color === orange) {
      a.ball(radius * 0.98, [0, 0, 0], color, 2, GLOSSY);
      for (let k = 0; k < 5; k += 1) a.box([0.013, 0.004, 0.0025], [Math.cos((k / 5) * TAU) * 0.007, Math.sin((k / 5) * TAU) * 0.007, radius * 0.975], LEAVES[0], 0, { turn: [0, 0.15, (k / 5) * TAU] });
      return;
    }
    a.lathe(swollen(APPLE, radius), [0, 0, 0], color, 16, { ...GLOSSY, smooth: 70, foot: blend(color, CREAMY, 0.45) });
    a.tube([[0, 0, radius * 0.6], [0.002, 0.002, radius * 0.9], [0.008, 0.004, radius * 1.12]], 0.0028, STEM, 5);
    if (a.random() < 0.4) a.leaf(0.045, 0.024, [0.004, 0.002, radius], [0.35, 0, a.random() * TAU], LEAVES[1], LEAVES[0], 0);
  });
}

function yarn(a: Carver, radius: number, color: number): void {
  const wound = (reach: number, count: number, size: number) => Array.from({ length: count * 2 + 1 }, (_, i) => {
    const angle = (i / count - 1) * reach;
    const r = size - (i % 2 ? 0 : 0.0045);
    return [Math.max(0, Math.cos(angle)) * r, Math.sin(angle) * r] as const;
  });
  a.at([0, 0, 0], [a.random() * 2, a.random() * 2, a.random() * TAU], () => {
    a.lathe(wound(UP, 5, radius), [0, 0, 0], color, 14, { smooth: 90 });
    a.lathe(wound(0.42, 2, radius * 1.045), [0, 0, 0], blend(color, WHITE, 0.12), 14, { turn: [1.1, 0.3, 0], isOpen: true, smooth: 90 });
    a.lathe(wound(0.2, 1, radius * 1.075), [0, 0, 0], blend(color, INK, 0.1), 14, { turn: [0.3, 1.2, 0], isOpen: true, smooth: 90 });
  });
  a.tube(curved([[radius * 0.9, 0, -radius * 0.3], [radius * 1.08, 0.02, -radius * 0.7], [radius * 0.95, 0.05, -radius * 0.95]], 3), 0.0028, color, 4);
}

function bun(a: Carver, radius: number, color: number): void {
  const crust = blend(color, 0x9a5a28, 0.35);
  a.at([0, 0, -radius * 0.2], [0, 0, a.random() * TAU], () => {
    a.lathe(swollen(BUN, radius), [0, 0, 0], crust, 16, { smooth: 70, foot: blend(color, CREAMY, 0.55) });
    for (const turn of [0, UP]) a.tube([-0.62, -0.32, 0, 0.32, 0.62].map((share): Vec => [Math.cos(turn) * share * radius, Math.sin(turn) * share * radius, radius * (0.665 - share * share * 0.52)]), 0.0065, CREAMY, 6);
    for (let k = 0; k < 6; k += 1) {
      const [angle, r] = [k * 2.4, radius * (0.24 + (k % 3) * 0.17)];
      a.quad(0.011, 0.007, [Math.cos(angle) * r, Math.sin(angle) * r, radius * 0.68 - ((r * r) / radius) * 0.5], 0xf4e6c4, { turn: [-UP, 0, angle] });
    }
  });
}

function petal(a: Carver, long: number, wide: number, color: number): void {
  const rows = [[0.08, 0.3], [0.6, 1], [1, 0.4]].map(([out, share]) => [-1, 0, 1].map((side): Vec => [side * share! * wide * 0.5, out! * long, 0.3 * wide * share! * Math.abs(side) - 0.22 * long * out! * out!]));
  a.sheet(rows, [0, long / 2, -1], (row) => ({ color: blend(color, row ? WHITE : INK, 0.14) }), 80);
}

function bloom(a: Carver, radius: number, color: number): void {
  a.tube([[0, 0, -radius * 1.1], [0, 0, -radius * 0.2]], 0.005, LEAVES[0], 4);
  for (const [ring, count] of [8, 6].entries()) {
    for (let k = 0; k < count; k += 1) a.at([0, 0, -radius * 0.2 + ring * 0.012], [0.35 + ring * 0.42, 0, ((k + ring * 0.5) / count) * TAU], () => petal(a, radius * (1.12 - ring * 0.26), radius * (0.72 - ring * 0.12), color));
  }
  a.ball(radius * 0.24, [0, 0, radius * 0.18], 0xe8b13c, 1, { stretch: [1, 1, 0.6] });
}

const WARES = { fruit, yarn, bun, bloom } as const satisfies Partial<Record<GoodKind, (a: Carver, radius: number, color: number) => void>>;
export type Ware = keyof typeof WARES;

export function ware(a: Carver, kind: Ware, radius: number, at: Vec, color: number): void {
  a.good(kind, () => a.closeUp(() => a.at(at, [0, 0, 0], () => WARES[kind](a, radius, color)), () => a.ball(radius, at, color, 1)));
}

export function crate(a: Carver, [w, d, h]: Vec, at: Vec): void {
  a.closeUp(() => a.at(at, [0, 0, 0], () => {
    const wood = blend(oak, walnut, 0.35);
    for (const x of SIDES) for (const y of SIDES) a.box([0.02, 0.02, h - 0.002], [x * (w / 2 - 0.018), y * (d / 2 - 0.018), 0], walnut, 0.002);
    for (const s of SIDES) for (const z of [-0.29, 0.21]) {
      const tone = () => blend(wood, WHITE, a.random() * 0.16);
      a.box([w, 0.0075, h * 0.4], [0, s * (d / 2 - 0.004), z * h], tone(), 0.0015);
      a.box([0.0075, d - 0.016, h * 0.4], [s * (w / 2 - 0.004), 0, z * h], tone(), 0.0015);
    }
    a.box([w - 0.018, d - 0.018, 0.012], [0, 0, h * 0.02], 0xd9c48c, 0.004);
    for (let k = 0; k < 5; k += 1) a.box([0.06, 0.0025, 0.002], [(a.random() - 0.5) * (w - 0.09), (a.random() - 0.5) * (d - 0.09), h * 0.02 + 0.0075], blend(0xe8d49a, walnut, a.random() * 0.3), 0, { turn: [0, (a.random() - 0.5) * 0.12, a.random() * TAU] });
  }), () => a.box([w, d, h], at, walnut));
}

export function pricePeg(a: Carver, price: string, at: Vec): void {
  a.at(at, [-0.16, 0, 0], () => {
    a.box([0.007, 0.004, 0.13], [0, 0.003, 0.045], oak, 0.001);
    a.box([0.105, 0.0035, 0.07], [0, -0.001, 0.12], INK, 0.0015);
    a.print(price, 0.034, [0, -0.0035, 0.117], PAPER, [0, 0, 0], 0.00275);
  });
}

export function canopy(a: Carver, w: number, z: number, color: number, out: number, drop: number): void {
  const count = Math.max(4, Math.round(w / 0.42));
  const FINE = 4;
  const columns = count * FINE;
  const across = (column: number) => (column / columns - 0.5) * w;
  const sag = (column: number, down: number) => 0.035 * Math.sin(down * Math.PI) * (0.7 + 0.3 * Math.cos((column / FINE) * TAU));
  const cloth = Array.from({ length: 7 }, (_, row) => Array.from({ length: columns + 1 }, (__, column): Vec => [across(column), (-out * row) / 6, z + 0.02 - (drop * row) / 6 - sag(column, row / 6)]));
  const stripe = (_: number, column: number) => ({ color: Math.floor(column / FINE) % 2 ? WHITE : color });
  a.sheet(cloth, [0, -out / 2, -10], stripe, 80);
  const hem = Array.from({ length: columns + 1 }, (_, column): Vec => [across(column), -out - 0.004 - 0.006 * Math.cos((column / FINE) * TAU), z - drop - 0.085 - 0.062 * Math.sin(((column % FINE) / FINE) * Math.PI)]);
  a.sheet([cloth.at(-1)!, hem.map(([x, y], column): Vec => [x, y + 0.004, z - drop - 0.05 + 0.002 * (column % 2)]), hem], [0, 0, z - drop], stripe, 60);
  a.tube(hem, 0.004, blend(color, INK, 0.25), 5);
  a.tube([[-w / 2, -out + 0.02, z - drop - 0.006], [w / 2, -out + 0.02, z - drop - 0.006]], 0.014, walnut, 8);
  a.tube([[-w / 2, 0, z - 0.004], [w / 2, 0, z - 0.004]], 0.014, walnut, 8);
  for (const s of SIDES) a.tube([[s * (w / 2 - 0.02), 0, z - 0.006], [s * (w / 2 - 0.02), -out + 0.02, z - drop - 0.01]], 0.012, walnut, 8);
}

export function stallCounter(a: Carver, w: number, color: number): void {
  const count = 12;
  a.box([w - 0.04, 1.04, 0.72], [0, 0, 0.4], blend(walnut, INK, 0.45));
  for (const s of SIDES) {
    for (let i = 0; i < count; i += 1) a.box([(w - 0.02) / count - 0.005, 0.02, 0.71], [((i + 0.5) / count - 0.5) * (w - 0.02), s * 0.53, 0.405], blend(oak, walnut, a.random() * 0.35), 0.003);
    for (let i = 0; i < 5; i += 1) a.box([0.02, 0.205, 0.71], [s * (w / 2 - 0.012), (i - 2) * 0.21, 0.405], blend(oak, walnut, a.random() * 0.35), 0.003);
    a.box([w + 0.005, 0.022, 0.07], [0, s * 0.545, 0.11], walnut, 0.004);
    a.box([w + 0.005, 0.022, 0.07], [0, s * 0.545, 0.69], walnut, 0.004);
    for (let i = 0; i < 7; i += 1) screw(a, [(i / 6 - 0.5) * (w - 0.12), -0.5565, s < 0 ? 0.11 : 0.69], [UP, 0, 0], STEEL);
  }
  for (let i = 0; i < 5; i += 1) a.box([w + 0.03, 0.222, 0.032], [0, (i - 2) * 0.224, 0.784], blend(oak, walnut, 0.08 + a.random() * 0.25), 0.004);
  a.box([0.94, 0.014, 0.26], [0, -0.558, 0.4], INK, 0.004);
  for (const s of SIDES) {
    a.box([0.97, 0.018, 0.02], [0, -0.559, 0.4 + s * 0.135], oak, 0.004);
    a.box([0.02, 0.018, 0.29], [s * 0.475, -0.559, 0.4], oak, 0.004);
    a.box([0.05, 0.004, 0.018], [s * 0.36, -0.5665, 0.33], color);
  }
  a.print("FRESH TODAY", 0.084, [0, -0.5665, 0.42], PAPER, [0, 0, 0], 0.00575);
  a.quad(0.56, 0.006, [0, -0.5665, 0.334], color);
}

export function scale(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0], () => {
    a.box([0.2, 0.17, 0.05], [0, 0, 0.025], 0x3f7f78, 0.014, GLOSSY);
    a.cylinder(0.062, 0.022, [0, -0.05, 0.1], 0x3f7f78, 0.006, 24, { ...GLOSSY, turn: [UP - 0.25, 0, 0] });
    a.cylinder(0.054, 0.003, [0, -0.071, 0.1055], PAPER, 0, 24, { turn: [UP - 0.25, 0, 0] });
    a.box([0.003, 0.002, 0.045], [0.008, -0.079, 0.121], 0xc8443c, 0, { turn: [-0.25, 0.4, 0] });
    a.cylinder(0.014, 0.1, [0, 0.03, 0.05], STEEL, 0.002, 10, POLISHED);
    a.lathe([[0, 0.148], [0.09, 0.15], [0.118, 0.166], [0.121, 0.172], [0.114, 0.169], [0.088, 0.155], [0, 0.153]], [0, 0.03, 0], STEEL, 24, { ...POLISHED, smooth: 50 });
  });
}
