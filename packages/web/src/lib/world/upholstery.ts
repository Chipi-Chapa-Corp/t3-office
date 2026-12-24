import type { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, SIDES, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const HEM = 0x2a1b16;

const squared = (share: number, power: number): number => Math.sign(share) * Math.abs(share) ** power;

export function pillow(a: Carver, [wide, deep, high]: Vec, at: Vec, turn: Vec, color: number, piping: number | null = null): void {
  const [rows, columns] = [8, 24];
  a.at(at, turn, () => {
    const edge = (lift: number, round: number): Vec => {
      const flat = squared(Math.cos(lift), 0.42);
      return [(wide / 2) * flat * squared(Math.cos(round), 0.36), (deep / 2) * flat * squared(Math.sin(round), 0.36), (high / 2) * squared(Math.sin(lift), 0.72)];
    };
    const spokes = (lift: number): Vec[] => Array.from({ length: columns + 1 }, (_, i) => edge(lift, ((i % columns) / columns + 0.5 / columns) * TAU));
    a.sheet(Array.from({ length: rows + 1 }, (_, row) => spokes((row / rows - 0.5) * Math.PI)), [0, 0, 0], (row) => ({ color: blend(color, row < rows / 2 ? 0x1a100c : WHITE, row < rows / 2 ? 0.14 : 0.03) }), 80);
    if (piping !== null) a.tube(spokes(0).slice(0, columns), 0.0055, piping, 5, { isClosed: true });
  });
}

function turnedLeg(a: Carver, x: number, y: number, height: number): void {
  a.lathe([[0.013, 0], [0.016, 0.004], [0.017, 0.02], [0.015, 0.024]], [x, y, 0], BRASS, 12, { smooth: 40 });
  a.lathe([[0.014, 0.022], [0.02, height * 0.5], [0.026, height * 0.72], [0.02, height * 0.8], [0.028, height * 0.88], [0.028, height]], [x, y, 0], WALNUT, 14, { smooth: 60 });
}

interface Seating {
  readonly width: number;
  readonly depth: number;
  readonly seats: number;
  readonly seatTop: number;
  readonly backTop: number;
  readonly cloth: number;
}

export function seating(a: Carver, { width, depth, seats, seatTop, backTop, cloth }: Seating): void {
  const [half, arm] = [width / 2, 0.145];
  const inner = width - arm * 2;
  const light = blend(cloth, WHITE, 0.13);
  const seam = blend(cloth, 0x140b08, 0.4);
  for (const x of SIDES) for (const y of SIDES) turnedLeg(a, x * (half - 0.07), y * (depth / 2 - 0.07), 0.135);
  a.box([width - 0.05, depth - 0.06, 0.03], [0, 0.01, 0.142], HEM, 0.005);
  a.box([width - 0.03, depth - 0.05, 0.2], [0, 0.005, 0.25], cloth, 0.022);
  a.tube([[-half + 0.03, -depth / 2 + 0.018, 0.165], [half - 0.03, -depth / 2 + 0.018, 0.165]], 0.005, seam, 5);
  const back = depth / 2 - 0.05;
  pillow(a, [inner + 0.17, 0.13, backTop - 0.2], [0, back, (backTop + 0.2) / 2], [-0.1, 0, 0], cloth, seam);
  for (let i = 0; i < seats; i += 1) {
    const [wide, x] = [inner / seats, ((i + 0.5) / seats - 0.5) * inner];
    pillow(a, [wide - 0.004, depth - 0.2, 0.15], [x, -0.07, seatTop - 0.075], [0, 0, 0], light, seam);
    pillow(a, [wide - 0.01, 0.09, backTop - seatTop - 0.06], [x, back - 0.1, (backTop + seatTop) / 2 - 0.02], [-0.12, 0, 0], light, seam);
    for (const [dx, dz] of [[-0.24, 0.05], [0.24, 0.05], [0, 0.05]] as const) a.ball(0.011, [x + dx * wide, back - 0.148 + dz * 0.12, (backTop + seatTop) / 2 + dz], seam, 1, { stretch: [1, 0.6, 1] });
  }
  for (const side of SIDES) {
    const x = side * (half - arm / 2);
    a.box([arm - 0.02, depth - 0.07, 0.3], [x, -0.005, 0.37], cloth, 0.03);
    a.at([x + side * 0.008, 0, seatTop + 0.085], [UP, 0, 0], () => {
      a.cylinder(arm / 2 + 0.012, depth - 0.06, [0, 0, -depth / 2 + 0.035], cloth, 0.016, 18);
      a.cylinder(arm / 2 - 0.004, 0.006, [0, 0, depth / 2 - 0.026], light, 0.002, 18);
      for (let i = 0; i < 12; i += 1) a.ball(0.0052, [Math.cos((i / 12) * TAU) * (arm / 2 + 0.001), Math.sin((i / 12) * TAU) * (arm / 2 + 0.001), depth / 2 - 0.022], BRASS, 1);
    });
  }
}

export function readingLamp(a: Carver, x: number, y: number): void {
  a.at([x, y, 0], [0, 0, 0], () => {
    a.lathe([[0.135, 0], [0.137, 0.008], [0.125, 0.018], [0.05, 0.028], [0.02, 0.045]], [0, 0, 0], BRASS, 28, { smooth: 45 });
    a.tube([[0, 0, 0.04], [0, 0, 1.36]], 0.0095, BRASS, 10);
    for (const z of [0.5, 0.92]) a.lathe([[0.01, 0], [0.017, 0.006], [0.017, 0.014], [0.01, 0.02]], [0, 0, z], 0xe0bd72, 14, { smooth: 60 });
    a.lathe([[0.205, 1.3], [0.2, 1.31], [0.115, 1.53], [0.108, 1.53], [0.19, 1.312]], [0, 0, 0], 0xffdfa8, 30, { smooth: 40, isOpen: true, glow: true, foot: 0xfff0cf });
    a.ring(0.204, 0.004, [0, 0, 1.303], 0xb98a4a, 30, 5);
    a.ring(0.113, 0.0035, [0, 0, 1.532], 0xb98a4a, 24, 5);
    a.tube([[0.05, 0, 1.33], [0.052, 0, 1.2]], 0.0022, 0xe0bd72, 4);
    a.ball(0.007, [0.052, 0, 1.194], BRASS, 1);
  });
}

export function suitcase(a: Carver, [wide, deep, high]: Vec, at: Vec, turn: number, hide: number): void {
  const dark = blend(hide, 0x1a0f0a, 0.4);
  a.at(at, [0, 0, turn], () => a.good("suitcase", () => {
    a.box([wide, deep, high], [0, 0, high / 2], hide, 0.022);
    a.box([wide + 0.003, deep + 0.003, 0.006], [0, 0, high * 0.62], dark);
    for (const x of SIDES) {
      a.box([0.028, deep + 0.006, high + 0.005], [x * wide * 0.27, 0, high / 2], dark, 0.004);
      a.box([0.036, 0.012, 0.04], [x * wide * 0.27, -deep / 2 - 0.005, high * 0.62], BRASS, 0.004);
      for (const y of SIDES) for (const z of [0.03, high - 0.03]) a.box([0.05, 0.05, 0.05], [x * (wide / 2 - 0.021), y * (deep / 2 - 0.021), z - (z < high / 2 ? 0.007 : -0.007)], dark, 0.018);
    }
    a.tube([[-0.06, -deep / 2, high * 0.76], [-0.05, -deep / 2 - 0.03, high * 0.77], [0.05, -deep / 2 - 0.03, high * 0.77], [0.06, -deep / 2, high * 0.76]], 0.0085, dark, 8);
    a.box([0.075, 0.004, 0.05], [wide * 0.08, -deep / 2 - 0.001, high * 0.3], 0xe9d9b4, 0.001, { turn: [0, 0.16, 0] });
    a.box([0.06, 0.005, 0.014], [wide * 0.08, -deep / 2 - 0.0015, high * 0.3 + 0.008], 0xb8473c, 0, { turn: [0, 0.16, 0] });
  }));
}
