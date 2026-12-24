import type { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LIT, OAK, PAINTED, SIDES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";
import { TRAM_KEEPSAKES } from "./tramKeepsakes.ts";

const GREEN = 0x2f5d46;
const LINES = [0xd4443f, 0x3f86b8, 0xe0a030, 0x2f5d46] as const;

export const SHELF = { piece: 0.5, radius: 0.25, depth: 0.15 } as const;
const GAUGE = 0.03;
export const DESTINATIONS = ["DEPOT", "HOME", "SORRY"] as const;

function track(a: Carver, from: Vec, length: number): void {
  const [x0, y, z] = from;
  for (const s of SIDES) a.box([length, 0.006, 0.01], [x0 + length / 2, y + s * GAUGE, z + 0.012], STEEL);
  const ties = Math.round(length / 0.0833);
  for (let i = 0; i < ties; i += 1) a.box([0.022, 0.1, 0.008], [x0 + ((i + 0.5) * length) / ties, y, z + 0.004], 0x5a4030);
}

function shelf(a: Carver): void {
  a.box([SHELF.piece + 0.002, SHELF.depth, 0.02], [0, 0, -0.01], OAK);
  a.box([SHELF.piece + 0.002, 0.008, 0.035], [0, -SHELF.depth / 2, 0.006], CREAM);
  track(a, [-SHELF.piece / 2, 0, 0], SHELF.piece);
  a.tube([[0, 0.07, -0.13], [0, 0.05, -0.05], [0, -0.05, -0.022]], 0.007, BRASS, 5);
}

function bridge(a: Carver): void {
  track(a, [-SHELF.piece / 2, 0, 0], SHELF.piece);
  for (const s of SIDES) {
    const y = s * 0.062;
    a.box([SHELF.piece + 0.002, 0.01, 0.014], [0, y, -0.006], 0x8c3f38);
    a.box([SHELF.piece + 0.002, 0.008, 0.01], [0, y, 0.11], 0x8c3f38);
    along(4, SHELF.piece, (x, i) => a.tube([[x - 0.06, y, i % 2 ? 0.11 : 0], [x + 0.06, y, i % 2 ? 0 : 0.11]], 0.005, 0x8c3f38, 4));
  }
}

function bend(a: Carver): void {
  const steps = 6;
  const at = (r: number, i: number, z: number): Vec => [Math.sin((i / steps) * UP) * r, SHELF.radius - Math.cos((i / steps) * UP) * r, z];
  const ring = (r: number, z: number) => Array.from({ length: steps + 1 }, (_, i) => at(r, i, z));
  const [near, far] = [SHELF.radius - SHELF.depth / 2, SHELF.radius + SHELF.depth / 2];
  a.sheet([ring(near, -0.02), ring(near, 0), ring(far, 0), ring(far, -0.02), ring(near, -0.02)], [0.16, 0.09, -0.01], () => ({ color: OAK }));
  for (const s of SIDES) a.tube(ring(SHELF.radius + s * GAUGE, 0.012), 0.005, STEEL, 4);
  for (let i = 0; i < 5; i += 1) a.box([0.022, 0.1, 0.008], at(SHELF.radius, i + 0.5, 0.004), 0x5a4030, 0, { turn: [0, 0, ((i + 0.5) / steps) * UP] });
}

function portal(a: Carver): void {
  const stones = 9;
  a.box([0.2, 0.006, 0.12], [0, 0, 0.06], 0x120f10);
  a.cylinder(0.1, 0.006, [0, 0.003, 0.12], 0x120f10, 0, 16, { turn: [UP, 0, 0] });
  for (let i = 0; i < stones; i += 1) {
    const turn = ((i + 0.5) / stones) * Math.PI;
    a.box([0.045, 0.03, 0.04], [Math.cos(turn) * 0.118, -0.005, 0.12 + Math.sin(turn) * 0.118], any(a, [0xb9ad98, 0xa89c88, 0xc7bda8]), 0.004, { turn: [0, UP - turn, 0] });
  }
  for (const s of SIDES) for (const z of [0.02, 0.06, 0.1]) a.box([0.045, 0.03, 0.037], [s * 0.118, -0.005, z], any(a, [0xb9ad98, 0xa89c88, 0xc7bda8]), 0.004);
}

function modelTram(a: Carver): void {
  a.box([0.34, 0.07, 0.05], [0, 0, 0.055], WHITE, 0.008, PAINTED);
  a.box([0.335, 0.068, 0.045], [0, 0, 0.102], CREAM, 0.004);
  for (const s of SIDES) along(5, 0.29, (x) => a.box([0.042, 0.002, 0.032], [x, s * 0.035, 0.104], 0xffd890, 0, LIT));
  for (const s of SIDES) {
    a.box([0.002, 0.05, 0.03], [s * 0.168, 0, 0.106], 0xffd890, 0, LIT);
    a.ball(0.008, [s * 0.171, 0, 0.06], 0xfff0c0, 1, LIT);
  }
  a.box([0.33, 0.076, 0.014], [0, 0, 0.13], 0xd8d2c2, 0.006);
  a.tube([[-0.05, 0, 0.137], [0, 0, 0.165], [0.05, 0, 0.137]], 0.003, IRON, 4);
  a.box([0.006, 0.06, 0.004], [0, 0, 0.167], IRON);
  for (const x of SIDES) for (const y of SIDES) a.cylinder(0.018, 0.008, [x * 0.07, y * GAUGE + 0.004, 0.03], IRON, 0, 10, { turn: [UP, 0, 0] });
}

function tramFront(a: Carver): void {
  const arc = (r: number, z: number, from = -1, to = 1) => Array.from({ length: 9 }, (_, i): Vec => {
    const turn = (from + ((to - from) * i) / 8) * 1.15;
    return [Math.sin(turn) * r * 0.8, r * 0.42 - Math.cos(turn) * r * 0.42, z];
  });
  const wide = 0.75;
  const skin = (low: number, high: number, r: number, color: number) => {
    a.sheet([arc(r, low), arc(r, high)], [0, 0.6, (low + high) / 2], () => ({ color }), 40);
    a.sheet([arc(r - 0.03, low), arc(r - 0.03, high)], [0, -9, (low + high) / 2], () => ({ color }), 40);
    a.sheet([arc(r, high), arc(r - 0.03, high)], [0, 0.4, low - 9], () => ({ color }));
  };
  skin(0.12, 0.62, wide, GREEN);
  skin(0.62, 0.7, wide + 0.006, 0xc9a053);
  skin(0.7, 0.98, wide, CREAM);
  skin(1.86, 2.0, wide, CREAM);
  a.box([1.3, 0.62, 0.12], [0, 0.32, 0.06], IRON);
  for (const i of [0, 2, 6, 8]) {
    const [x, y] = arc(wide - 0.025, 0)[i]!;
    a.box([0.05, 0.05, 0.9], [x, y, 1.42], CREAM, 0.01);
  }
  for (const [x, y, w] of [[0, 0.02, 0.62], [-0.52, 0.2, 0.36], [0.52, 0.2, 0.36]] as const) a.box([w, 0.02, 0.05], [x, y, 0.985], WALNUT, 0.01, { turn: [0, 0, x === 0 ? 0 : -Math.sign(x) * 0.85 + Math.sign(x) * 1.7] });
  a.cylinder(0.11, 0.05, [0, 0.0, 0.5], CREAM, 0.012, 16, { turn: [UP, 0, 0] });
  a.cylinder(0.085, 0.02, [0, -0.045, 0.5], 0xfff0c0, 0, 16, { turn: [UP, 0, 0], glow: true });
  a.box([0.9, 0.2, 0.26], [0, 0.08, 2.12], IRON, 0.02);
  for (const s of SIDES) {
    const x = s * 0.63;
    for (const [z, h, color] of [[0.37, 0.5, GREEN], [0.66, 0.08, 0xc9a053], [0.84, 0.28, CREAM], [1.93, 0.14, CREAM]] as const) a.box([0.04, 0.6, h], [x, 0.74, z], color);
    a.box([0.045, 0.05, 1.9], [x, 1.03, 1.05], CREAM, 0.01);
    a.box([0.05, 0.6, 0.04], [x, 0.74, 1.0], WALNUT, 0.01);
    a.tube([[x, 1.09, 0.7], [x, 1.13, 0.74], [x, 1.13, 1.44], [x, 1.09, 1.48]], 0.014, BRASS, 7);
    a.write("4", 0.3, [x + s * 0.024, 0.74, 0.37], 0xe8c878, [0, 0, s * UP], 0.014);
  }
}

function destination(a: Carver, name: string): void {
  for (const [y, turn] of [[-0.024, 0], [0.184, Math.PI]] as const) {
    a.box([0.84, 0.008, 0.2], [0, y, 0], 0x8a7748, 0, LIT);
    a.at([0, y + (turn ? 0.006 : -0.006), 0], [0, 0, turn], () => {
      a.write(name, 0.13, [0.1, 0, 0], 0x17181c, [0, 0, 0], 0.01);
      a.write("4", 0.15, [-0.33, 0, 0], 0xb0322c, [0, 0, 0], 0.013);
    });
  }
}

function controller(a: Carver): void {
  a.cylinder(0.15, 0.78, [0, 0, 0], GREEN, 0.02, 18);
  a.cylinder(0.17, 0.05, [0, 0, 0.78], BRASS, 0.015, 18);
  for (let i = 0; i < 9; i += 1) a.box([0.008, 0.03, 0.004], [Math.sin(i * 0.5 - 2) * 0.14, Math.cos(i * 0.5 - 2) * 0.14, 0.832], IRON, 0, { turn: [0, 0, -(i * 0.5 - 2)] });
  a.box([0.12, 0.012, 0.16], [0, 0.148, 0.5], CREAM, 0.004);
  a.write("4", 0.1, [0, 0.157, 0.5], 0xb0322c, [0, 0, Math.PI], 0.008);
}

function crank(a: Carver): void {
  a.cylinder(0.03, 0.04, [0, 0, 0], BRASS, 0.006, 12);
  a.box([0.19, 0.034, 0.018], [0.07, 0, 0.04], BRASS, 0.007);
  turned(a, [[0.012, 0], [0.024, 0.03], [0.022, 0.08], [0, 0.092]], [0.15, 0, 0.045], WALNUT, 10);
}

function driverStool(a: Carver): void {
  a.cylinder(0.17, 0.03, [0, 0, 0], IRON, 0.01, 14);
  a.cylinder(0.03, 0.5, [0, 0, 0.02], STEEL, 0, 8);
  a.cylinder(0.19, 0.06, [0, 0, 0.5], 0x7a3b2e, 0.025, 16);
  a.tube([[-0.15, -0.12, 0.54], [-0.17, -0.18, 0.74], [0.17, -0.18, 0.74], [0.15, -0.12, 0.54]], 0.012, IRON, 6);
  a.box([0.34, 0.04, 0.14], [0, -0.18, 0.76], 0x7a3b2e, 0.018);
}

function tramBench(a: Carver): void {
  for (const x of SIDES) {
    a.box([0.035, 0.5, 0.05], [x * 0.48, -0.28, 0.03], IRON, 0.008);
    a.tube([[x * 0.48, -0.46, 0.04], [x * 0.48, -0.44, 0.42], [x * 0.48, -0.1, 0.43], [x * 0.48, -0.02, 0.96]], 0.018, IRON, 6);
    a.tube([[x * 0.48, -0.08, 0.62], [x * 0.48, -0.26, 0.66], [x * 0.48, -0.42, 0.6]], 0.014, BRASS, 6);
  }
  for (let i = 0; i < 7; i += 1) a.box([1.0, 0.044, 0.02], [0, -0.13 - i * 0.053, 0.445 - Math.sin((i / 6) * Math.PI) * 0.012], i % 2 ? OAK : 0xa87848, 0.006);
  for (let i = 0; i < 8; i += 1) a.box([1.0, 0.02, 0.044], [0, -0.095 + i * 0.0105, 0.5 + i * 0.055], i % 2 ? OAK : 0xa87848, 0.006);
  a.tube([[-0.36, -0.025, 0.95], [-0.3, 0, 1.0], [0.3, 0, 1.0], [0.36, -0.025, 0.95]], 0.012, BRASS, 6);
}

function stopPole(a: Carver): void {
  a.cylinder(0.2, 0.05, [0, -0.22, 0], IRON, 0.015, 16);
  a.cylinder(0.022, 1.68, [0, -0.22, 0.04], GREEN, 0, 8);
  a.cylinder(0.2, 0.024, [0, -0.208, 1.9], 0xf0c04c, 0.006, 24, { turn: [UP, 0, 0] });
  a.ring(0.18, 0.011, [0, -0.235, 1.9], GREEN, 24, 5, [UP, 0, 0]);
  a.write("4", 0.2, [0, -0.24, 1.9], GREEN, [0, 0, 0], 0.016);
  a.box([0.3, 0.02, 0.42], [0, -0.24, 1.4], GREEN, 0.008);
  a.box([0.26, 0.008, 0.38], [0, -0.252, 1.4], CREAM);
  for (let i = 0; i < 9; i += 1) a.box([0.2 - (i % 3) * 0.04, 0.004, 0.012], [-0.01, -0.258, 1.55 - i * 0.038], i === 4 ? 0xb0322c : 0x4a4d55);
  for (const s of SIDES) a.tube([[0, -0.22, 1.66], [s * 0.12, -0.26, 1.67], [s * 0.14, -0.3, 1.72]], 0.01, BRASS, 5);
}

function cap(a: Carver): void {
  a.cylinder(0.105, 0.06, [0, 0, 0], 0x24324f, 0.01, 16);
  a.lathe([[0.105, 0], [0.145, 0.035], [0.13, 0.055], [0, 0.06]], [0, 0, 0.055], 0x24324f, 18);
  a.ring(0.106, 0.007, [0, 0, 0.012], 0xc9a053, 18, 4);
  a.box([0.17, 0.09, 0.01], [0, -0.115, 0.004], 0x17181c, 0.004, { turn: [0.3, 0, 0] });
  a.ball(0.02, [0, -0.11, 0.055], BRASS, 1, { stretch: [1, 0.4, 1] });
}

function uniform(a: Carver): void {
  a.tube([[-0.16, -0.08, -0.05], [0, -0.08, 0], [0.16, -0.08, -0.05]], 0.012, WALNUT, 5);
  a.tube([[0, -0.08, 0], [0, -0.05, 0.05], [0, -0.01, 0.03]], 0.006, STEEL, 5);
  a.box([0.4, 0.13, 0.66], [0, -0.09, -0.38], 0x24324f, 0.05, { taper: 0.88 });
  for (const s of SIDES) {
    a.tube([[s * 0.17, -0.09, -0.08], [s * 0.24, -0.1, -0.3], [s * 0.235, -0.12, -0.6]], 0.052, 0x24324f, 8);
    a.box([0.09, 0.012, 0.2], [s * 0.05, -0.16, -0.16], 0x1b2740, 0.004, { turn: [0, s * 0.35, 0] });
    a.cylinder(0.054, 0.02, [s * 0.235, -0.12, -0.61], 0xc9a053, 0, 8);
  }
  for (const z of [-0.3, -0.42, -0.54]) a.ball(0.013, [0, -0.162, z], BRASS, 1);
}

export const ROUTES: readonly (readonly (readonly [number, number])[])[] = [
  [[-0.62, 0.26], [-0.2, 0.26], [0.1, -0.04], [0.62, -0.04]],
  [[-0.56, -0.28], [-0.3, -0.28], [0.12, 0.14], [0.12, 0.32]],
  [[-0.4, 0.33], [-0.4, -0.12], [0.4, -0.12], [0.4, -0.33]],
  [[-0.64, 0.08], [0.24, 0.08], [0.42, 0.26], [0.62, 0.26]],
];

function routeMap(a: Carver): void {
  a.box([1.5, 0.03, 0.86], [0, -0.015, 0], WALNUT, 0.01);
  a.box([1.42, 0.01, 0.78], [0, -0.033, 0], 0xf2ead6);
  a.sheet([[[-0.7, -0.039, -0.1], [-0.2, -0.039, -0.02], [0.3, -0.039, -0.22], [0.7, -0.039, -0.16]], [[-0.7, -0.039, -0.02], [-0.2, -0.039, 0.05], [0.3, -0.039, -0.13], [0.7, -0.039, -0.08]]], [0, 1, 0], () => ({ color: 0xb4d3dc }));
  ROUTES.forEach((route, i) => {
    a.tube(route.map(([x, z]): Vec => [x, -0.042, z]), i === 3 ? 0.012 : 0.008, LINES[i]!, 5);
    for (const [x, z] of route) a.cylinder(0.02, 0.006, [x, -0.042, z], CREAM, 0, 10, { turn: [UP, 0, 0] });
  });
  a.write("4", 0.09, [0.64, -0.044, 0.34], LINES[3], [0, 0, 0], 0.008);
}

function stationClock(a: Carver): void {
  a.cylinder(0.2, 0.09, [0, 0, 0], IRON, 0.02, 24, { turn: [UP, 0, 0] });
  a.cylinder(0.175, 0.006, [0, -0.09, 0], 0xf6f1e2, 0, 24, { turn: [UP, 0, 0] });
  for (let i = 0; i < 12; i += 1) {
    const turn = (i / 12) * TAU;
    a.box([i % 3 ? 0.008 : 0.016, 0.004, 0.036], [Math.sin(turn) * 0.145, -0.098, Math.cos(turn) * 0.145], 0x17181c, 0, { turn: [0, turn, 0] });
  }
  a.cylinder(0.011, 0.012, [0, -0.1, 0], 0xb0322c, 0, 8, { turn: [UP, 0, 0] });
}

function clockHand(a: Carver, length: number, wide: number, depth: number): void {
  a.box([wide, 0.004, length], [0, -depth, length / 2 - 0.015], 0x17181c);
}

export const BENCH_DRAWERS = [0.2, 0.4, 0.6] as const;

function workBench(a: Carver): void {
  a.box([1.2, 0.62, 0.035], [0, -0.33, 0.75], OAK, 0.01);
  for (const x of SIDES) {
    for (const s of SIDES) a.box([0.02, 0.54, 0.66], [x * 0.4 + s * 0.17, -0.31, 0.4], WALNUT, 0.006);
    a.box([0.34, 0.02, 0.66], [x * 0.4, -0.05, 0.4], WALNUT);
    for (const z of BENCH_DRAWERS) a.box([0.33, 0.5, 0.012], [x * 0.4, -0.31, z - 0.1], WALNUT);
  }
  a.box([0.5, 0.36, 0.008], [0, -0.36, 0.772], 0x3f6e52);
  for (let i = 0; i < 4; i += 1) turned(a, [[0.022, 0], [0.022, 0.05], [0.018, 0.056], [0, 0.056]], [-0.48 + i * 0.06, -0.16, 0.768], [GREEN, CREAM, 0xb0322c, 0xe0a030][i]!, 8);
  disc(a, 0.034, 0.09, [0.42, -0.14, 0.768], 0x7f9fb5, 10);
  for (let i = 0; i < 5; i += 1) a.tube([[0.42, -0.14, 0.8], [0.42 + Math.cos(i * 1.3) * 0.03, -0.14 + Math.sin(i * 1.3) * 0.03, 0.94 + (i % 3) * 0.02]], 0.004, i % 2 ? OAK : 0xb0322c, 4);
  a.tube([[0.5, -0.06, 0.76], [0.5, -0.06, 1.12], [0.24, -0.24, 1.26]], 0.01, IRON, 6);
  turned(a, [[0.09, 0], [0.04, 0.1], [0, 0.11]], [0.2, -0.27, 1.17], GREEN, 14);
}

export const TRAM_DRIVER_PROPS: Recipes = {
  tram_shelf: made(40, shelf, 0.1),
  tram_bridge: made(41, bridge, 0.1),
  tram_bend: made(42, bend, 0.1),
  tram_portal: made(43, portal, 0.1),
  tram_model: made(44, modelTram, 0.1),
  tram_front: made(45, tramFront, 0.4),
  ...Object.fromEntries(DESTINATIONS.map((name, i) => [`tram_roll_${i}`, made(100 + i, (a) => destination(a, name), 0)])),
  tram_controller: made(46, controller, 0.3),
  tram_crank: made(47, crank, 0.1),
  tram_stool: made(48, driverStool, 0.3),
  tram_bench: made(49, tramBench, 0.4),
  tram_stop: made(50, stopPole, 0.3),
  tram_cap: made(51, cap, 0.1),
  tram_uniform: made(52, uniform, 0.2),
  tram_map: made(53, routeMap, 0.1),
  tram_clock: made(54, stationClock, 0.1),
  tram_hour_hand: made(57, (a) => clockHand(a, 0.1, 0.014, 0.102), 0),
  tram_minute_hand: made(58, (a) => clockHand(a, 0.15, 0.01, 0.107), 0),
  tram_map_light: made(59, (a) => a.ball(0.016, [0, -0.052, 0], 0xffe08a, 1, LIT), 0),
  tram_workbench: made(55, workBench, 0.4),
  tram_workbench_bulb: made(56, (a) => a.cylinder(0.08, 0.004, [0.2, -0.27, 1.172], 0xffe2ae, 0, 14, LIT), 0),
  ...TRAM_KEEPSAKES,
};
