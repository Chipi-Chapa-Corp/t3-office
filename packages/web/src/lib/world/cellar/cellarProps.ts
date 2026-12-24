import { Carver } from "../carver.ts";
import type { PackedGeometry } from "../kitFormat.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LIT, OAK, REDS, SIDES, SPINES, STEEL, stool, turned, UP, WALNUT } from "../shopJoinery.ts";

const COPPER = 0xb8704a;
const ENAMEL = 0xe9e6dc;
const NAVY = 0x33476b;
const CARTON = 0xc49a68;
const GREY = 0x9ba4a6;
const TANK = 0xb5483c;
const RUBBER = 0x24272c;
const WARM = 0xffe6bd;

function pipe(a: Carver, path: readonly Vec[], radius: number, color: number): void {
  a.tube(path, radius, color, 9, { smooth: 60 });
  for (const at of path.slice(1, -1)) a.ball(radius * 1.32, at, blend(color, 0, 0.16), 2);
}

function gauge(a: Carver, at: Vec, radius: number, needle: number): void {
  a.at(at, [UP, 0, 0], () => {
    a.cylinder(radius, 0.05, [0, 0, 0], BRASS, 0.008, 18);
    a.cylinder(radius * 0.84, 0.004, [0, 0, 0.05], 0xfffbf0, 0, 18);
    a.box([radius * 0.09, radius * 0.7, 0.004], [Math.sin(needle) * radius * 0.28, Math.cos(needle) * radius * 0.28, 0.057], 0xb8312c, 0, { turn: [0, 0, -needle] });
    a.cylinder(radius * 0.11, 0.01, [0, 0, 0.054], IRON, 0, 8);
  });
}

function wheel(a: Carver, at: Vec, turn: Vec, radius: number, color: number): void {
  a.at(at, turn, () => {
    a.cylinder(radius * 0.17, 0.09, [0, 0, -0.05], IRON, 0, 8);
    a.ring(radius, radius * 0.15, [0, 0, 0.03], color, 16, 6);
    for (let i = 0; i < 3; i += 1) a.box([radius * 2, radius * 0.18, radius * 0.14], [0, 0, 0.03], color, 0, { turn: [0, 0, (i * Math.PI) / 3] });
  });
}

function carton(a: Carver, [w, d, h]: Vec, [x, y, z]: Vec, turn: number, color = CARTON): void {
  a.at([x, y, z], [0, 0, turn], () => {
    a.box([w, d, h], [0, 0, h / 2], color, 0.006);
    a.box([w * 0.16, d + 0.004, 0.004], [0, 0, h], 0xe2c79b);
    a.box([w * 0.16, 0.004, h * 0.3], [0, -d / 2 - 0.001, h * 0.85], 0xe2c79b);
    a.box([w * 0.34, 0.004, h * 0.26], [w * 0.24, -d / 2 - 0.001, h * 0.42], CREAM);
  });
}

function rack(a: Carver, w: number, decks: readonly number[], height: number): void {
  for (const x of SIDES) for (const y of SIDES) a.box([0.045, 0.045, height], [(x * (w - 0.05)) / 2, y * 0.2, height / 2], NAVY, 0.004);
  for (const z of decks) {
    a.box([w, 0.45, 0.03], [0, 0, z], OAK, 0.005);
    for (const y of SIDES) a.box([w, 0.02, 0.06], [0, y * 0.215, z - 0.02], NAVY);
  }
  a.tube([[-w / 2 + 0.04, 0.2, 0.2], [w / 2 - 0.04, 0.2, height - 0.2]], 0.009, NAVY, 5);
}

function monitor(a: Carver, [x, y, z]: Vec, turn: number): void {
  a.at([x, y, z], [0, 0, turn], () => {
    a.box([0.46, 0.035, 0.29], [0, 0, 0.25], RUBBER, 0.01);
    a.box([0.43, 0.006, 0.26], [0, -0.018, 0.25], 0x3d4c5c);
    a.box([0.05, 0.04, 0.12], [0, 0.02, 0.06], IRON);
    a.box([0.2, 0.15, 0.012], [0, 0.01, 0.006], IRON, 0.004);
  });
}

function drum(a: Carver, x: number, door: number, isWasher: boolean): void {
  a.box([0.62, 0.6, 0.86], [x, 0, 0.45], ENAMEL, 0.022);
  a.box([0.6, 0.012, 0.13], [x, -0.301, 0.8], 0xd2d4d0, 0.004);
  a.cylinder(0.036, 0.03, [x + 0.2, -0.3, 0.8], IRON, 0.006, 14, { turn: [UP, 0, 0] });
  a.box([0.13, 0.006, 0.05], [x - 0.02, -0.31, 0.8], 0x9fe0c4, 0, LIT);
  for (let i = 0; i < 3; i += 1) a.cylinder(0.012, 0.014, [x - 0.24 + i * 0.045, -0.306, 0.8], i === 0 ? 0xd9534a : GREY, 0, 8, { turn: [UP, 0, 0] });
  a.ring(0.2, 0.03, [x, -0.305, 0.44], isWasher ? STEEL : 0xc8ccc8, 24, 8, [UP, 0, 0]);
  a.cylinder(0.18, 0.012, [x, -0.298, 0.44], door, 0, 24, { turn: [UP, 0, 0] });
  if (isWasher) for (let i = 0; i < 9; i += 1) a.ball(0.05 + a.random() * 0.025, [x + (a.random() - 0.5) * 0.22, -0.3, 0.35 + a.random() * 0.12], any(a, [0xd9a7a0, 0x8fb0ba, 0xe9e0cd, 0xe0c27a]), 2, { stretch: [1.3, 0.35, 0.8] });
  a.box([0.05, 0.03, 0.09], [x + 0.21, -0.32, 0.44], GREY, 0.008);
  a.box([0.6, 0.5, 0.05], [x, 0.02, 0.025], RUBBER);
}

export const CELLAR_ROOM_PROPS = {
  boiler: () => {
    const a = new Carver(950, 0.45);
    a.cylinder(0.52, 0.09, [0, 0, 0], IRON, 0.02, 24);
    a.lathe([[0.46, 0.09], [0.48, 0.14], [0.48, 1.42], [0.44, 1.56], [0.28, 1.68], [0.14, 1.71], [0.14, 1.78]], [0, 0, 0], NAVY, 28, { smooth: 60 });
    for (const z of [0.2, 0.86, 1.4]) a.lathe([[0.483, z], [0.497, z + 0.008], [0.497, z + 0.052], [0.483, z + 0.06]], [0, 0, 0], BRASS, 28, { isOpen: true });
    for (let i = 0; i < 14; i += 1) { const t = (i / 14) * Math.PI * 2; a.ball(0.013, [Math.cos(t) * 0.497, Math.sin(t) * 0.497, 0.89], 0xe4c07c, 1); }
    a.box([0.4, 0.1, 0.34], [0, -0.47, 0.42], IRON, 0.02);
    for (let i = 0; i < 4; i += 1) a.box([0.27, 0.012, 0.022], [0, -0.523, 0.34 + i * 0.05], 0xffa250, 0, LIT);
    a.box([0.03, 0.04, 0.14], [0.17, -0.535, 0.42], BRASS, 0.008);
    for (const z of [0.32, 0.52]) a.cylinder(0.018, 0.08, [-0.19, -0.52, z - 0.04], STEEL, 0, 8);
    gauge(a, [-0.13, -0.47, 1.12], 0.095, 0.7);
    gauge(a, [0.13, -0.47, 1.12], 0.095, -0.5);
    pipe(a, [[0, 0, 1.76], [0, 0, 2.12], [0, 0.32, 2.12], [0, 0.48, 2.12]], 0.105, STEEL);
    a.ring(0.112, 0.014, [0, 0, 1.94], GREY, 18, 5);
    pipe(a, [[0.44, 0, 0.32], [0.62, 0, 0.32], [0.62, 0, 2.38]], 0.032, COPPER);
    pipe(a, [[-0.42, 0.06, 1.3], [-0.62, 0.06, 1.3], [-0.62, 0.06, 2.38]], 0.032, COPPER);
    wheel(a, [0.62, -0.05, 1.02], [UP, 0, 0], 0.075, 0xc8463c);
    wheel(a, [-0.62, 0.01, 1.62], [UP, 0, 0], 0.075, 0x3f7f8c);
    return a;
  },
  water_tank: () => {
    const a = new Carver(951, 0.45);
    for (const [x, y] of [[-0.18, -0.18], [0.18, -0.18], [0, 0.2]] as const) a.cylinder(0.022, 0.34, [x, y, 0], IRON, 0, 8);
    a.lathe([[0.02, 0.28], [0.2, 0.31], [0.31, 0.42], [0.33, 0.56], [0.33, 1.06], [0.31, 1.2], [0.2, 1.31], [0.02, 1.34]], [0, 0, 0], TANK, 24, { smooth: 60 });
    a.ring(0.332, 0.012, [0, 0, 0.81], blend(TANK, 0, 0.3), 24, 5);
    a.box([0.2, 0.006, 0.13], [0, -0.332, 0.98], CREAM, 0.004);
    pipe(a, [[0, 0, 1.32], [0, 0, 1.52], [0, 0.26, 1.52], [0, 0.26, 2.38]], 0.026, COPPER);
    gauge(a, [0, -0.04, 1.52], 0.06, 0.2);
    pipe(a, [[0, 0, 0.3], [0, 0, 0.14], [-0.5, 0, 0.14]], 0.026, COPPER);
    a.cylinder(0.075, 0.2, [-0.36, 0, 0.15], 0x3f7f58, 0.02, 14);
    a.box([0.12, 0.12, 0.1], [-0.36, 0, 0.4], IRON, 0.012);
    return a;
  },
  shelf_office: () => {
    const a = new Carver(952, 0.35);
    rack(a, 1.6, [0.14, 0.74, 1.32, 1.88], 1.95);
    monitor(a, [-0.5, 0.02, 0.755], 0.12);
    monitor(a, [-0.06, 0.06, 0.755], -0.18);
    carton(a, [0.44, 0.36, 0.3], [0.5, 0, 0.755], 0.06);
    carton(a, [0.36, 0.3, 0.19], [0.5, 0.02, 1.055], -0.14, 0xb78a5a);
    carton(a, [0.52, 0.38, 0.38], [-0.46, 0, 0.155], -0.04);
    carton(a, [0.4, 0.36, 0.32], [0.08, 0, 0.155], 0.07, 0xb78a5a);
    for (let i = 0; i < 4; i += 1) a.box([0.4, 0.14, 0.025], [0.54, -0.02 + (i % 2) * 0.012, 0.17 + i * 0.027], i % 2 ? 0xd8d6cc : RUBBER, 0.004, { turn: [0, 0, 0.04 * (i - 1.5)] });
    for (let i = 0, x = -0.72; i < 9; i += 1, x += 0.078) a.box([0.066, 0.28, 0.31], [x, 0, 1.49], SPINES[i]!, 0.004, { turn: [0, i > 6 ? -0.14 : 0, 0] });
    a.lathe([[0.075, 0], [0.105, 0.14], [0.11, 0.2]], [0.16, 0, 1.335], 0xc8794f, 14);
    for (let i = 0; i < 7; i += 1) a.leaf(0.3, 0.085, [0.16, 0, 1.51], [0.5 + a.random() * 0.5, 0, i * 0.9], 0x6f9c56, 0x3f6e42, 0);
    a.box([0.36, 0.26, 0.2], [0.55, 0, 1.435], 0x4f7c86, 0.02);
    a.box([0.38, 0.28, 0.035], [0.55, 0, 1.545], 0xe0ddd2, 0.01);
    return a;
  },
  shelf_paint: () => {
    const a = new Carver(953, 0.35);
    rack(a, 1.6, [0.14, 0.74, 1.32, 1.88], 1.95);
    const tins = [0xd9534a, 0x3f86b8, 0xf0c04c, 0x5aa36a, 0xe9e2d4, 0x6f4a7c] as const;
    for (const [i, [x, y, z, size]] of ([[-0.62, 0.02, 0.755, 1], [-0.36, 0.05, 0.755, 1], [-0.49, 0.03, 0.965, 1], [-0.12, -0.02, 0.755, 0.8], [0.09, 0.05, 0.755, 0.8], [-0.66, 0, 1.335, 0.7]] as const).entries()) {
      a.cylinder(0.1 * size, 0.2 * size, [x, y, z], STEEL, 0.006, 16);
      a.cylinder(0.103 * size, 0.12 * size, [x, y, z + 0.04 * size], tins[i]!, 0, 16);
    }
    a.lathe([[0.13, 0], [0.16, 0.26], [0.165, 0.27]], [0.54, 0, 0.755], 0x4a78a0, 16);
    a.box([0.09, 0.2, 0.05], [0.56, -0.02, 1.05], 0xe9d08a, 0.02, { turn: [0.5, 0, 0.4] });
    carton(a, [0.56, 0.38, 0.4], [-0.45, 0, 0.155], 0.03, 0xb8443f);
    a.box([0.09, 0.386, 0.406], [-0.45, 0, 0.357], 0xf0d79a, 0, { turn: [0, 0, 0.03] });
    const bulbs = [0xffd27a, 0xff8f7a, 0x9fe0c4, 0x9cc8ff] as const;
    for (let i = 0; i < 15; i += 1) { const t = i * 1.25; a.ball(0.021, [0.2 + Math.cos(t) * (0.1 + i * 0.006), Math.sin(t) * 0.13, 0.19 + i * 0.011], bulbs[i % 4]!, 1); }
    a.ring(0.13, 0.03, [0.2, 0, 0.2], 0x37543c, 16, 5);
    a.ring(0.12, 0.028, [0.2, 0, 0.25], 0x37543c, 16, 5);
    for (let i = 0; i < 3; i += 1) a.ring(0.13, 0.016, [0.58, 0, 0.19 + i * 0.036], 0xd98663, 18, 6);
    for (let i = 0; i < 3; i += 1) a.cylinder(0.035, 1.1, [-0.36 + i * 0.075, 0.05, 1.39], [0xe9d9b8, 0xbfd0c8, 0xd8b0a0][i]!, 0, 12, { turn: [0, UP, 0] });
    a.box([0.3, 0.2, 0.16], [0.4, -0.02, 1.98], 0xc8463c, 0.02);
    a.tube([[0.3, -0.02, 2.06], [0.3, -0.02, 2.12], [0.5, -0.02, 2.12], [0.5, -0.02, 2.06]], 0.012, IRON, 6);
    return a;
  },
  washing_machines: () => {
    const a = new Carver(954, 0.4);
    drum(a, -0.34, 0x4a6470, true);
    drum(a, 0.34, 0x2f3942, false);
    a.box([1.36, 0.62, 0.04], [0, 0, 0.9], OAK, 0.012);
    a.lathe([[0.17, 0], [0.22, 0.2], [0.23, 0.21]], [0.36, 0, 0.92], 0xd8b88a, 16);
    for (let i = 0; i < 7; i += 1) a.ball(0.09, [0.36 + (a.random() - 0.5) * 0.2, (a.random() - 0.5) * 0.2, 1.12 + a.random() * 0.05], any(a, [0xf2ede0, 0x8fb0ba, 0xd9a7a0, 0xe0c27a]), 2, { stretch: [1.2, 1, 0.6] });
    a.box([0.16, 0.1, 0.25], [-0.42, 0.08, 1.045], 0x4a78a0, 0.02);
    a.cylinder(0.03, 0.04, [-0.42, 0.08, 1.17], 0xf0c04c, 0, 10);
    pipe(a, [[-0.6, 0.26, 0.98], [-0.6, 0.26, 1.35], [0.5, 0.26, 1.35], [0.5, 0.26, 2.4]], 0.02, COPPER);
    return a;
  },
  workbench: () => {
    const a = new Carver(955, 0.4);
    a.box([1.7, 0.62, 0.07], [0, 0, 0.86], OAK, 0.012, { foot: WALNUT });
    for (const x of SIDES) for (const y of SIDES) a.box([0.08, 0.08, 0.83], [x * 0.76, y * 0.24, 0.415], WALNUT, 0.008);
    a.box([1.56, 0.5, 0.035], [0, 0, 0.2], WALNUT, 0.006);
    a.box([0.46, 0.34, 0.24], [-0.42, 0, 0.34], TANK, 0.018);
    for (const z of [0.29, 0.38]) a.box([0.42, 0.01, 0.07], [-0.42, -0.174, z], blend(TANK, 0xffffff, 0.12), 0.004);
    stool(a, 0.32, 0.02, 0x3f7f8c);
    a.box([1.66, 0.03, 0.74], [0, 0.29, 1.32], 0xd9c39c, 0.006);
    for (const [i, x] of [-0.68, -0.5, -0.32].entries()) {
      a.box([0.03, 0.03, 0.2 + i * 0.03], [x, 0.255, 1.28], any(a, [0xc8463c, 0xf0c04c, 0x3f86b8]), 0.008);
      a.box([0.014, 0.014, 0.16], [x, 0.255, 1.46 + i * 0.02], STEEL);
    }
    a.box([0.032, 0.03, 0.34], [-0.1, 0.255, 1.3], WALNUT, 0.008);
    a.box([0.15, 0.045, 0.05], [-0.1, 0.25, 1.48], IRON, 0.01);
    a.box([0.38, 0.008, 0.1], [0.3, 0.262, 1.42], STEEL, 0, { turn: [0, 0.12, 0] });
    a.box([0.13, 0.025, 0.12], [0.55, 0.255, 1.4], 0xc8463c, 0.02);
    a.ring(0.075, 0.012, [0.12, 0.262, 1.16], 0xf0c04c, 14, 5, [UP, 0, 0]);
    a.box([0.2, 0.2, 0.05], [0.58, -0.16, 0.92], 0x3f6f8a, 0.01);
    for (const y of [-0.27, -0.12]) a.box([0.16, 0.04, 0.13], [0.58, y, 1.0], 0x3f6f8a, 0.01);
    a.cylinder(0.012, 0.24, [0.46, -0.31, 0.985], STEEL, 0, 6, { turn: [0, UP, 0] });
    a.lathe([[0.034, 0], [0.036, 0.09]], [-0.24, -0.1, 0.895], 0xe9e2d4, 12);
    a.box([0.22, 0.15, 0.012], [0.08, -0.08, 0.902], 0xf6f0e0, 0, { turn: [0, 0, 0.3] });
    return a;
  },
  chair_stack: () => {
    const a = new Carver(956, 0.35);
    for (const [i, turn] of [0, 0.14, -0.1].entries()) {
      a.at([0, 0, i * 0.2], [0, 0, turn], () => {
        const cloth = [0x3f7f8c, 0xd98663, 0xe0c27a][i]!;
        a.box([0.44, 0.44, 0.05], [0, 0, 0.45], cloth, 0.02);
        a.box([0.42, 0.045, 0.32], [0, 0.23, 0.78], cloth, 0.02, { turn: [0.12, 0, 0] });
        for (const x of SIDES) {
          a.tube([[x * 0.21, -0.2, 0.44], [x * 0.235, -0.23, -0.0 + (i === 0 ? 0.01 : 0.18)]], 0.013, STEEL, 6);
          a.tube([[x * 0.2, 0.25, 0.92], [x * 0.21, 0.21, 0.44], [x * 0.235, 0.25, i === 0 ? 0.01 : 0.18]], 0.013, STEEL, 6);
        }
      });
    }
    a.cylinder(0.11, 1.55, [0.52, 0.12, 0], 0x7a4a5e, 0.01, 16, { turn: [0.06, -0.05, 0] });
    a.ring(0.112, 0.01, [0.49, 0.06, 1.1], CREAM, 16, 5, [0.06, -0.05, 0]);
    return a;
  },
  cellar_sofa: () => {
    const a = new Carver(957, 0.4);
    const [cloth, shade] = [0xb0603f, 0x8f4a32];
    a.box([1.96, 0.82, 0.22], [0, 0, 0.23], shade, 0.05);
    for (const x of SIDES) {
      a.box([0.2, 0.84, 0.42], [x * 0.94, 0, 0.42], cloth, 0.08);
      a.box([0.84, 0.66, 0.17], [x * 0.425, -0.07, 0.41], cloth, 0.06);
      a.box([0.84, 0.2, 0.46], [x * 0.425, 0.3, 0.66], cloth, 0.08, { turn: [-0.14, 0, 0] });
      for (const y of SIDES) a.cylinder(0.03, 0.13, [x * 0.86, y * 0.32, 0], WALNUT, 0, 8);
    }
    a.box([0.4, 0.14, 0.36], [-0.62, 0.12, 0.67], 0xe0c27a, 0.06, { turn: [-0.3, 0.12, 0.1] });
    a.box([0.62, 0.26, 0.02], [0.5, -0.19, 0.496], 0x5f8a80, 0.008);
    a.box([0.62, 0.12, 0.02], [0.5, -0.364, 0.469], 0x5f8a80, 0.008, { turn: [0.58, 0, 0] });
    a.box([0.62, 0.02, 0.24], [0.5, -0.412, 0.32], 0x5f8a80, 0.008);
    return a;
  },
  crate_stack: () => {
    const a = new Carver(958, 0.35);
    const crate = (x: number, y: number, z: number, turn: number, color: number, isFull: boolean) =>
      a.at([x, y, z], [0, 0, turn], () => {
        a.box([0.42, 0.32, 0.02], [0, 0, 0.012], color);
        for (const s of SIDES) {
          for (const up of [0.07, 0.17, 0.25]) a.box([0.42, 0.018, 0.055], [0, s * 0.152, up], color, 0.004);
          a.box([0.018, 0.3, 0.27], [s * 0.202, 0, 0.14], color, 0.004);
        }
        if (isFull) for (let i = 0; i < 12; i += 1) turned(a, [[0.034, 0], [0.034, 0.16], [0.013, 0.22], [0.013, 0.28], [0.016, 0.285], [0, 0.29]], [((i % 4) - 1.5) * 0.09, (Math.floor(i / 4) - 1) * 0.09, 0.02], any(a, [0x4d7a4a, 0x7a4a2a, 0x3f6e72]), 8);
      });
    crate(-0.26, 0, 0, 0.03, REDS[0], false);
    crate(-0.25, 0.01, 0.28, -0.05, 0x3f7f8c, false);
    crate(-0.26, 0, 0.56, 0.06, 0xe0b04c, true);
    crate(0.26, 0.02, 0, -0.04, 0xe0b04c, false);
    crate(0.27, 0, 0.28, 0.08, REDS[0], true);
    return a;
  },
  fuse_board: () => {
    const a = new Carver(959, 0.3);
    a.box([2.5, 0.05, 1.3], [0, -0.025, 1.45], 0x6b7478, 0.01);
    for (const [x, w] of [[-0.82, 0.62], [0, 0.78], [0.82, 0.62]] as const) {
      a.box([w, 0.14, 0.92], [x, -0.12, 1.42], GREY, 0.014);
      a.box([w - 0.08, 0.012, 0.8], [x, -0.194, 1.42], blend(GREY, 0xffffff, 0.16), 0.006);
      for (let row = 0; row < 3; row += 1) {
        a.box([w - 0.16, 0.01, 0.14], [x, -0.203, 1.18 + row * 0.24], 0x30363c, 0.004);
        along(Math.round((w - 0.18) / 0.055), w - 0.18, (at, i) => a.box([0.036, 0.03, 0.055], [x + at, -0.215, 1.18 + row * 0.24 + (i % 5 === 3 ? -0.02 : 0.02)], i % 5 === 3 ? 0xd9534a : CREAM, 0.004));
      }
      a.cylinder(0.014, 0.01, [x + w / 2 - 0.07, -0.196, 1.83], 0x8fe0a0, 0, 10, { ...LIT, turn: [UP, 0, 0] });
      for (const at of [-0.12, 0, 0.12]) a.tube([[x + at, -0.1, 1.88], [x + at, -0.07, 2.2], [x + at * 0.6, -0.04, 2.42]], 0.016, [RUBBER, 0x9a3b34, 0x4a5a6c][Math.round(at / 0.12) + 1]!, 6);
    }
    a.box([2.5, 0.1, 0.1], [0, -0.06, 2.42], 0x7b8488, 0.01);
    return a;
  },
  ceiling_pipes: () => {
    const a = new Carver(960, 0.2);
    for (const [y, z, radius, color] of [[0, -0.27, 0.085, 0xc9ccc8], [-0.2, -0.3, 0.036, COPPER], [-0.3, -0.3, 0.036, COPPER], [-0.44, -0.27, 0.055, 0x4f7c86]] as const) {
      a.tube([[-3.35, y, z], [3.35, y, z]], radius, color, 12, { smooth: 60 });
      for (const x of [-2.6, -0.9, 0.9, 2.6]) a.ring(radius + 0.006, 0.014, [x, y, z], IRON, 14, 5, [0, UP, 0]);
    }
    for (const x of [-2.6, -0.9, 0.9, 2.6]) {
      a.box([0.04, 0.62, 0.03], [x, -0.2, -0.2], IRON);
      for (const y of [0.08, -0.48]) a.box([0.02, 0.02, 0.2], [x, y, -0.1], IRON);
    }
    wheel(a, [1.7, -0.44, -0.4], [Math.PI, 0, 0], 0.075, 0xe0b04c);
    disc(a, 0.075, 0.09, [0.2, -0.44, -0.315], 0x4f7c86, 14, 0, { turn: [0, UP, 0] });
    return a;
  },
  cellar_joist: () => {
    const a = new Carver(962, 0);
    for (const z of [-0.006, -0.154]) a.box([6.7, 0.13, 0.012], [0, 0, z], 0x66717c);
    a.box([6.7, 0.012, 0.14], [0, 0, -0.08], 0x66717c);
    return a;
  },
  neon_tube: () => {
    const a = new Carver(961, 0);
    a.box([1.4, 0.13, 0.055], [0, 0, -0.2], 0xdde0dc, 0.012);
    for (const y of SIDES) a.cylinder(0.018, 1.28, [-0.64, y * 0.035, -0.245], WARM, 0, 8, { ...LIT, turn: [0, UP, 0] });
    for (const x of SIDES) {
      a.box([0.03, 0.12, 0.05], [x * 0.66, 0, -0.24], 0xc4c8c6, 0.006);
      a.tube([[x * 0.5, 0, -0.17], [x * 0.5, 0, 0]], 0.006, IRON, 4);
    }
    return a;
  },
} satisfies Readonly<Record<string, () => Carver>>;

export function carveCellar(): [string, PackedGeometry][] {
  return Object.entries(CELLAR_ROOM_PROPS).map(([name, make]) => [name, make().build()]);
}
