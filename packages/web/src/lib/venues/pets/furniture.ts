import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { along, any, BRASS, counter, CREAM, IRON, LEAVES, LIT, OAK, register, REDS, SIDES, STEEL, stool, TAU, TOYS, UP, WALNUT } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { BRANCHES, SHELF } from "./sizes.ts";

const SAGE = 0x7fa88c;
const TERRACOTTA = 0xd9784e;
const JAR = 0xcfe6e4;

function tin(a: Carver, color: number): void {
  a.cylinder(0.052, 0.13, [0, 0, 0], color, 0.006, 14);
  a.cylinder(0.0535, 0.05, [0, 0, 0.04], CREAM, 0, 14);
  a.cylinder(0.05, 0.012, [0, 0, 0.128], STEEL, 0.003, 14);
  a.ball(0.018, [0, -0.052, 0.066], TERRACOTTA, 1, { stretch: [1.4, 0.2, 0.8] });
}

function sack(a: Carver, color: number): void {
  a.box([0.24, 0.14, 0.34], [0, 0, 0.17], color, 0.05);
  a.box([0.2, 0.05, 0.05], [0, 0, 0.345], color, 0.015);
  a.box([0.17, 0.01, 0.17], [0, -0.069, 0.17], CREAM, 0.004);
  a.ball(0.034, [0, -0.074, 0.15], TERRACOTTA, 1, { stretch: [1.1, 0.16, 0.9] });
  for (const x of [-0.034, 0, 0.034]) a.ball(0.014, [x, -0.074, 0.198 - Math.abs(x) * 0.3], TERRACOTTA, 1, { stretch: [0.8, 0.3, 1] });
}

function bone(a: Carver, color: number): void {
  a.cylinder(0.014, 0.13, [-0.065, 0, 0.02], color, 0, 8, { turn: [0, UP, 0] });
  for (const x of SIDES) for (const y of SIDES) a.ball(0.021, [x * 0.07, y * 0.015, 0.02], color, 1);
}

function pot(a: Carver): void {
  a.lathe([[0.14, 0], [0.155, 0.42], [0.14, 0.42], [0.125, 0.03], [0, 0.03]], [0, 0, 0], SAGE, 16, { smooth: 40 });
  a.ring(0.15, 0.012, [0, 0, 0.42], BRASS, 18, 5);
}

function bulb(isLit: boolean): Carver {
  const a = new Carver(4620, 0);
  a.tube([[0, 0, 0.09], [0, 0, 0.62]], 0.006, IRON, 5);
  a.cylinder(0.024, 0.05, [0, 0, 0.05], BRASS, 0.004, 10);
  a.ball(0.048, [0, 0, 0], isLit ? 0xffe2a0 : 0x8b8f8c, 2, { glow: isLit });
  return a;
}

const board = (a: Carver, up: number, fill: () => void) => a.at([0, -0.02, up], [0, 0, 0], fill);

export const FURNITURE = {
  till: () => {
    const a = new Carver(4601, 0.35);
    counter(a, 1.7);
    register(a, 0.45);
    a.at([-0.52, -0.05, 0.99], [0, 0, 0], () => {
      a.lathe([[0.1, 0], [0.105, 0.015], [0.1, 0.03]], [0, 0, 0], JAR, 18);
      for (const up of [0.1, 0.2]) a.ring(0.108, 0.004, [0, 0, up], JAR, 20, 4);
      for (let i = 0; i < 6; i += 1) a.tube([[Math.cos(i) * 0.105, Math.sin(i) * 0.105, 0.02], [Math.cos(i) * 0.108, Math.sin(i) * 0.108, 0.24]], 0.0035, JAR, 4);
      a.ring(0.098, 0.008, [0, 0, 0.245], JAR, 20, 5);
    });
    a.at([0.02, -0.14, 0.992], [0, 0, 0.3], () => a.good("bell", () => {
      a.cylinder(0.05, 0.012, [0, 0, 0], IRON, 0.003, 16);
      a.lathe([[0.046, 0.012], [0.04, 0.035], [0.02, 0.05], [0, 0.053]], [0, 0, 0], BRASS, 14, { smooth: 70 });
    }));
    return a;
  },
  food_bar: () => {
    const a = new Carver(4602, 0.35);
    a.box([1.7, 0.5, 0.78], [0, 0, 0.39], WALNUT, 0.014);
    along(6, 1.66, (x) => a.box([0.262, 0.02, 0.62], [x, -0.255, 0.41], blend(SAGE, 0x9dc2a6, a.random()), 0.01));
    a.box([1.8, 0.6, 0.05], [0, 0, 0.8], OAK, 0.014);
    a.box([1.7, 0.04, 0.72], [0, 0.26, 1.16], WALNUT, 0.012);
    a.write("HELP YOURSELF", 0.1, [0, 0.235, 1.38], CREAM, [0, 0, 0], 0.007);
    along(4, 1.6, (x, i) => {
      a.box([0.34, 0.4, 0.14], [x, 0, 0.89], blend(OAK, CREAM, 0.35), 0.012);
      a.box([0.3, 0.36, 0.02], [x, 0, 0.95], [0xf0913c, 0x6f9f4a, 0xd8c08a, CREAM][i]!);
    });
    for (let i = 0; i < 40; i += 1) a.ball(0.014, [-0.6 + (a.random() - 0.5) * 0.28, (a.random() - 0.5) * 0.32, 0.965], any(a, [0xf0913c, 0xd8483a, 0xf0c04c]), 1, { stretch: [1.2, 1, 0.3] });
    for (let i = 0; i < 60; i += 1) a.ball(0.011, [0.2 + (a.random() - 0.5) * 0.28, (a.random() - 0.5) * 0.32, 0.965], any(a, [0x3a332c, 0xe6d3a0, 0xc99a5a]), 1, { stretch: [0.6, 1.2, 0.5] });
    return a;
  },
  flakes: () => {
    const a = new Carver(4603, 0);
    a.good("tin", () => tin(a, 0x3f86b8));
    return a;
  },
  lettuce: () => {
    const a = new Carver(4604, 0);
    a.good("lettuce", () => {
      for (let i = 0; i < 8; i += 1) a.ball(0.055, [Math.sin(i * 2.4) * 0.028, Math.cos(i * 2.4) * 0.028, 0.05 + (i % 3) * 0.012], blend(any(a, LEAVES), 0xc5e08a, 0.55), 1, { stretch: [0.9, 0.42, 1.05], turn: [0.3, 0, -i * 2.4], rough: 0.18 });
      a.ball(0.045, [0, 0, 0.055], 0xd9eaa0, 2, { rough: 0.12 });
    });
    return a;
  },
  seeds: () => {
    const a = new Carver(4605, 0);
    a.good("jar", () => {
      a.cylinder(0.052, 0.1, [0, 0, 0], 0xd8c08a, 0.008, 14);
      a.cylinder(0.0545, 0.02, [0, 0, 0.1], TERRACOTTA, 0.004, 14);
      a.ball(0.014, [0, 0, 0.124], CREAM, 1);
      for (let i = 0; i < 18; i += 1) a.ball(0.0085, [Math.sin(i * 1.7) * 0.051, Math.cos(i * 1.7) * 0.051, 0.015 + (i % 5) * 0.017], i % 3 ? 0x3a332c : CREAM, 1, { stretch: [0.7, 0.7, 1.2] });
    });
    return a;
  },
  comb: () => {
    const a = new Carver(4606, 0);
    a.good("tool", () => {
      a.box([0.075, 0.12, 0.022], [0, 0.02, 0.028], 0xd4544a, 0.01);
      a.cylinder(0.013, 0.12, [0, 0.08, 0.028], OAK, 0.004, 8, { turn: [-UP, 0, 0] });
      for (let i = 0; i < 20; i += 1) a.cylinder(0.0026, 0.02, [((i % 4) - 1.5) * 0.017, -0.026 + Math.floor(i / 4) * 0.021, 0], CREAM, 0, 4);
    });
    return a;
  },
  tree: () => {
    const a = new Carver(4607, 0.6);
    const bark = 0x8a6547;
    a.lathe([[0.36, 0], [0.38, 0.06], [0.36, 0.3], [0.33, 0.32]], [0, 0, 0], TERRACOTTA, 20);
    a.cylinder(0.31, 0.02, [0, 0, 0.3], 0x4a3a2c, 0, 18);
    a.tube([[0, 0, 0.2], [0.05, 0.02, 0.8], [-0.03, 0, 1.4], [0.04, -0.03, 2.0], [0, 0, 2.62]], 0.062, bark, 9, { smooth: 70 });
    for (const [x, up, z] of BRANCHES) {
      const from = up - 0.34;
      a.tube([[0, 0, from], [x * 0.45, -z * 0.45, from + 0.16], [x, -z, up - 0.017], [x * 1.42, -z * 1.42, up + 0.0]], 0.017, bark, 6, { smooth: 70 });
      for (let i = 0; i < 9; i += 1) {
        const share = 1.15 + a.random() * 0.45;
        a.leaf(0.17 + a.random() * 0.1, 0.075, [x * share, -z * share, up + 0.02], [a.random() * 0.9 - 0.2, 0, a.random() * TAU], any(a, LEAVES), 0x3f6e42, 1);
      }
    }
    for (let i = 0; i < 26; i += 1) a.leaf(0.22 + a.random() * 0.14, 0.09, [0, 0, 2.56 + a.random() * 0.1], [a.random() * 0.9, 0, i * 2.4], any(a, LEAVES), 0x3f6e42, 1);
    a.tube([[0.42, -0.3, 1.75], [0.42, -0.3, 1.32]], 0.004, CREAM, 4);
    a.ring(0.055, 0.008, [0.42, -0.3, 1.27], TOYS[2], 14, 5, [UP, 0, 0]);
    return a;
  },
  parrot_stand: () => {
    const a = new Carver(4608, 0.2);
    a.cylinder(0.2, 0.03, [0, 0, 0], IRON, 0.008, 18);
    a.cylinder(0.018, 1.25, [0, 0, 0.02], BRASS, 0, 8);
    a.cylinder(0.021, 0.62, [-0.31, 0, 1.27], OAK, 0.006, 10, { turn: [0, UP, 0] });
    for (const x of SIDES) {
      a.cylinder(0.046, 0.05, [x * 0.27, 0, 1.29], x < 0 ? STEEL : TERRACOTTA, 0.006, 12);
      a.ball(0.03, [x * 0.31, 0, 1.27], BRASS, 1);
    }
    a.box([0.36, 0.02, 0.12], [0, -0.03, 0.98], CREAM, 0.006);
    a.write("PROFESSOR", 0.05, [0, -0.044, 0.98], 0x3a4a60, [0, 0, 0], 0.004);
    return a;
  },
  stool: () => {
    const a = new Carver(4609, 0.2);
    stool(a, 0, 0, TERRACOTTA);
    return a;
  },
  shelf: () => {
    const a = new Carver(4610, 0.3);
    const { w, boards } = SHELF;
    for (const x of SIDES) a.box([0.04, 0.36, 1.86], [x * (w / 2), 0.0, 0.93], OAK, 0.008);
    a.box([w, 0.02, 1.8], [0, 0.17, 0.93], blend(SAGE, CREAM, 0.4));
    for (const up of [0.08, ...boards, 1.86]) a.box([w, 0.36, 0.03], [0, 0, up - 0.016], OAK, 0.006);
    board(a, 0.08, () => along(4, w - 0.1, (x, i) => a.at([x, 0, 0], [0, 0, 0], () => a.good("sack", () => sack(a, [SAGE, 0xe6b04a, 0x5b87a8, TERRACOTTA][i]!)))));
    board(a, boards[0], () => along(8, w - 0.1, (x, i) => a.at([x, i % 2 ? 0.02 : -0.03, 0], [0, 0, a.random()], () => a.good("tin", () => tin(a, TOYS[i % TOYS.length]!)))));
    board(a, boards[1], () => along(6, w - 0.1, (x, i) => a.at([x, 0, 0], [0, 0, 0], () => {
      if (i % 2) a.good("toy_ball", () => {
        a.ball(0.052, [0, 0, 0.052], TOYS[(i * 2) % TOYS.length]!, 2);
        a.ring(0.0515, 0.004, [0, 0, 0.052], CREAM, 16, 4, [0.7, 0.4, 0]);
      });
      else a.good("plush", () => {
        a.ball(0.055, [0, 0, 0.05], REDS[i % 3]!, 2, { stretch: [1, 0.9, 0.9] });
        a.ball(0.042, [0, -0.02, 0.125], REDS[i % 3]!, 2);
        for (const x of SIDES) a.ball(0.018, [x * 0.032, -0.012, 0.162], REDS[i % 3]!, 1);
        for (const x of SIDES) a.ball(0.0055, [x * 0.016, -0.058, 0.132], 0x1c1a20, 1);
      });
    })));
    board(a, boards[2], () => along(3, w - 0.1, (x, i) => a.at([x, 0, 0], [0, 0, i * 0.4], () => a.good("box", () => {
      a.box([0.26, 0.2, 0.2], [0, 0, 0.1], [0xf2d9a8, 0xa9c7ac, 0xe8b09a][i]!, 0.01);
      a.at([0, -0.1, 0.09], [UP, 0, 0], () => bone(a, CREAM));
    }))));
    return a;
  },
  pet_bed: () => {
    const a = new Carver(4611, 0.2);
    a.ring(0.27, 0.085, [0, 0, 0.085], 0xffffff, 22, 9);
    a.cylinder(0.25, 0.07, [0, 0, 0.01], CREAM, 0.02, 20);
    a.at([0.05, -0.02, 0.085], [0, 0, 0.6], () => bone(a, 0xf0dfc2));
    return a;
  },
  toy_basket: () => {
    const a = new Carver(4612, 0.2);
    a.lathe([[0.2, 0], [0.25, 0.3], [0.235, 0.3], [0.19, 0.03], [0, 0.03]], [0, 0, 0], 0xc79a5c, 18, { smooth: 30 });
    for (const up of [0.08, 0.16, 0.24]) a.ring(0.205 + up * 0.17, 0.01, [0, 0, up], 0xa87a42, 20, 4);
    for (let i = 0; i < 6; i += 1) a.at([Math.sin(i * 2.4) * 0.11, Math.cos(i * 2.4) * 0.11, 0.26], [0, 0, 0], () => a.good("toy_ball", () => a.ball(0.062, [0, 0, 0.03], TOYS[i]!, 2)));
    return a;
  },
  umbrella_stand: () => {
    const a = new Carver(4613, 0.2);
    pot(a);
    for (const [x, y, color, lean] of [[0.05, 0.02, 0x35507a, 0.1], [-0.05, -0.03, 0xd4544a, -0.12]] as const) {
      a.lathe([[0.012, 0], [0.034, 0.3], [0.012, 0.66]], [x, y, 0.12], color, 8, { turn: [0, lean, 0] });
      a.tube([[x + lean * 0.62, y, 0.74], [x + lean * 0.86, y, 0.9], [x + lean * 0.9 + 0.045, y, 0.94], [x + lean * 0.9 + 0.075, y, 0.89]], 0.011, WALNUT, 6, { smooth: 70 });
    }
    return a;
  },
  hay_bale: () => {
    const a = new Carver(4614, 0.2);
    a.box([0.52, 0.34, 0.32], [0, 0, 0.16], 0xe2c27a, 0.03);
    for (const x of [-0.13, 0.13]) a.box([0.014, 0.35, 0.33], [x, 0, 0.16], 0x9a6a3a, 0.004);
    for (let i = 0; i < 60; i += 1) a.box([0.09, 0.006, 0.006], [(a.random() - 0.5) * 0.5, (a.random() - 0.5) * 0.36, 0.02 + a.random() * 0.31], any(a, [0xf0d698, 0xcfa95c, 0xf5e2b0]), 0, { turn: [a.random(), a.random() * 0.6, a.random() * 3] });
    return a;
  },
  express_sign: () => {
    const a = new Carver(4615, 0);
    a.box([0.92, 0.04, 0.44], [0, -0.02, 0], IRON, 0.012);
    a.box([0.86, 0.012, 0.38], [0, -0.04, 0], 0x1f2a35);
    a.write("EXPRESS", 0.085, [0, -0.052, 0.115], 0xffc45a, [0, 0, 0], 0.0055, LIT);
    a.write("CURTAIN   ON THE HOUR", 0.043, [0, -0.052, 0.005], CREAM, [0, 0, 0], 0.003);
    a.write("WINDOW   AT HALF PAST", 0.043, [0, -0.052, -0.07], CREAM, [0, 0, 0], 0.003);
    a.write("NEVER LATE", 0.036, [0, -0.052, -0.145], 0x8fd06a, [0, 0, 0], 0.0028);
    return a;
  },
  buffer: () => {
    const a = new Carver(4616, 0);
    a.box([0.36, 0.05, 0.06], [0, 0, 0.07], 0xd4544a, 0.012);
    for (const x of SIDES) {
      a.box([0.04, 0.05, 0.1], [x * 0.13, 0, 0.05], WALNUT, 0.008);
      a.cylinder(0.024, 0.03, [x * 0.09, -0.02, 0.07], STEEL, 0.005, 10, { turn: [UP, 0, 0] });
    }
    return a;
  },
  boiler: () => {
    const a = new Carver(4617, 0.4);
    a.cylinder(0.3, 1.35, [0, 0, 0.12], 0xb8693f, 0.05, 20);
    for (const up of [0.3, 1.25]) a.ring(0.305, 0.016, [0, 0, up], BRASS, 22, 5);
    for (let i = 0; i < 3; i += 1) a.cylinder(0.03, 0.14, [Math.cos(i * 2.1) * 0.2, Math.sin(i * 2.1) * 0.2, 0], IRON, 0, 8);
    a.tube([[0, 0, 1.45], [0, 0, 1.9], [-0.1, 0.05, 2.15], [-0.1, 0.05, 2.74]], 0.055, 0x9a5a38, 10, { smooth: 60 });
    a.tube([[-0.29, 0, 0.45], [-0.55, 0, 0.45], [-0.62, 0, 0.38], [-0.62, 0, 0.02]], 0.028, 0x9a5a38, 8, { smooth: 60 });
    a.cylinder(0.07, 0.03, [0, -0.3, 1.05], CREAM, 0.006, 16, { turn: [UP, 0, 0] });
    a.box([0.006, 0.006, 0.05], [0.01, -0.335, 1.065], 0xb83a34, 0, { turn: [0, 0.6, 0] });
    a.box([0.17, 0.02, 0.1], [0, -0.3, 0.4], IRON, 0.01);
    a.box([0.12, 0.006, 0.02], [0, -0.314, 0.4], 0xff9a4a, 0, LIT);
    return a;
  },
  crates: () => {
    const a = new Carver(4618, 0.4);
    const crate = (x: number, y: number, z: number, turn: number) => a.at([x, y, z], [0, 0, turn], () => {
      a.box([0.52, 0.42, 0.36], [0, 0, 0.18], 0xb98a5a, 0.008);
      for (const up of [0.06, 0.18, 0.3]) for (const side of SIDES) a.box([0.54, 0.016, 0.085], [0, side * 0.215, up], blend(0xb98a5a, 0xd2a673, a.random()), 0.004);
    });
    crate(0, 0, 0, 0.06);
    crate(0.05, 0.02, 0.36, -0.14);
    a.at([0.02, 0, 0.72], [0, 0, 0.3], () => a.good("bucket", () => {
      a.lathe([[0.1, 0], [0.13, 0.22], [0.122, 0.22], [0.095, 0.02], [0, 0.02]], [0, 0, 0], STEEL, 16);
      a.ring(0.13, 0.008, [0, 0, 0.22], STEEL, 18, 4);
    }));
    return a;
  },
  bowl: () => {
    const a = new Carver(4619, 0.1);
    a.lathe([[0.1, 0], [0.13, 0.055], [0.12, 0.058], [0.085, 0.02], [0, 0.018]], [0, 0, 0], 0x5b87a8, 18, { smooth: 40 });
    a.write("MOSS", 0.036, [0, -0.118, 0.03], CREAM, [-0.4, 0, 0], 0.003);
    return a;
  },
  bulb: () => bulb(true),
  bulb_dark: () => bulb(false),
  cord: () => {
    const a = new Carver(4621, 0);
    a.tube([[0, 0, 0], [0, 0, -1.36]], 0.0035, CREAM, 4);
    a.ball(0.018, [0, 0, -1.38], TERRACOTTA, 1, { stretch: [1, 1, 1.4] });
    return a;
  },
  glowcap: () => {
    const a = new Carver(4622, 0.1);
    for (const [x, y, size] of [[0, 0, 1], [0.07, 0.03, 0.62], [-0.05, 0.055, 0.48]] as const) {
      a.tube([[x, y, 0], [x + 0.01, y, 0.06 * size], [x, y, 0.12 * size]], 0.012 * size, 0xf2ead0, 6, { smooth: 70 });
      a.lathe([[0.056 * size, 0], [0.05 * size, 0.024 * size], [0.024 * size, 0.045 * size], [0, 0.05 * size]], [x, y, 0.108 * size], 0x7fe6cf, 12, { smooth: 70, glow: true });
    }
    return a;
  },
  pebble: () => {
    const a = new Carver(4623, 0);
    a.ball(0.026, [0, 0, 0.018], 0xffffff, 2, { stretch: [1.15, 0.9, 0.7], paint: true });
    a.ball(0.0265, [0, 0, 0.018], 0x9ff5df, 1, { stretch: [0.75, 0.94, 0.5], glow: true });
    return a;
  },
} satisfies Recipes;
