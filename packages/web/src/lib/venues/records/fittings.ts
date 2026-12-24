import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { blend } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, PAINTED, SIDES, SPINES, STEEL, TAU, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";
import { BARREL, BIN, binsOf, RACKS, type Rack, RAIL, SLEEVE } from "./sizes.ts";

const HORN: readonly (readonly [number, number])[] = [[0.045, 0], [0.055, 0.2], [0.08, 0.42], [0.13, 0.62], [0.22, 0.8], [0.36, 0.94], [0.56, 1.02], [0.585, 1.02], [0.57, 1.0]];

function bin(a: Carver, x: number, y: number, turn: number, width: number): void {
  a.at([x, y, 0], [0, 0, turn], () => {
    a.box([width - 0.02, 0.62, 0.03], [0, 0, 0.5], WALNUT);
    for (const side of SIDES) a.box([0.025, 0.64, 0.3], [side * (width / 2 - 0.012), 0, 0.64], OAK, 0.006);
    a.box([width, 0.025, 0.24], [0, -0.32, 0.61], OAK, 0.008);
    a.box([width, 0.025, 0.32], [0, 0.32, 0.65], OAK, 0.008);
  });
}

const rack = (seed: number, plan: Rack) => () => {
  const a = new Carver(seed, 0.35);
  const depth = plan.facings.length * BIN.depth;
  const length = plan.bins * BIN.width;
  a.box([length, depth - 0.12, 0.08], [0, 0, 0.12], IRON);
  a.box([length, depth - 0.02, 0.05], [0, 0, 0.47], OAK, 0.01);
  for (const x of [-1, 0, 1]) a.box([0.07, depth - 0.1, 0.46], [x * (length / 2 - 0.06), 0, 0.23], WALNUT, 0.01);
  along(Math.round(length / 0.75), length - 0.2, (x, i) => a.box([0.62, depth - 0.2, 0.26], [x, 0, 0.3], blend(0xa8794c, 0xd0a06a, (i * 0.37) % 1), 0.012));
  for (const { along: x, aside, turn } of binsOf(plan)) bin(a, x, aside, turn, BIN.width);
  return a;
};

export const FITTINGS = {
  rack: rack(1321, RACKS.rack),
  rack_double: rack(1322, RACKS.rack_double),
  frame: () => {
    const a = new Carver(1337, 0);
    const side = SLEEVE.side + 0.07;
    for (const edge of SIDES) {
      a.box([side + 0.03, 0.03, 0.03], [0, 0, SLEEVE.side / 2 + (edge * side) / 2], 0xffffff, 0.006, PAINTED);
      a.box([0.03, 0.03, side], [(edge * side) / 2, 0, SLEEVE.side / 2], 0xffffff, 0.006, PAINTED);
    }
    a.box([side, 0.008, side], [0, 0.008, SLEEVE.side / 2], CREAM);
    return a;
  },
  gold: () => {
    const a = new Carver(1338, 0);
    a.box([0.5, 0.03, 0.62], [0, -0.015, 0], WALNUT, 0.012);
    a.box([0.43, 0.012, 0.55], [0, -0.028, 0], 0x23262f);
    a.cylinder(0.165, 0.012, [0, -0.034, 0.07], 0xffffff, 0.003, 32, { turn: [UP, 0, 0], paint: true });
    a.cylinder(0.055, 0.004, [0, -0.047, 0.07], CREAM, 0, 18, { turn: [UP, 0, 0] });
    a.box([0.2, 0.006, 0.07], [0, -0.037, -0.19], BRASS);
    return a;
  },
  rail: () => {
    const a = new Carver(1323, 0);
    a.box([RAIL.length, 0.07, 0.03], [0, -0.04, 0], OAK, 0.008);
    a.box([RAIL.length, 0.012, 0.045], [0, -0.075, 0.02], BRASS, 0.004);
    return a;
  },
  horn: () => {
    const a = new Carver(1324, 0.4);
    a.box([0.84, 0.62, 0.92], [0, 0.1, 0.5], WALNUT, 0.03);
    a.box([0.7, 0.03, 0.74], [0, -0.215, 0.5], 0x211d20, 0.02);
    a.cylinder(0.29, 0.03, [0, -0.225, 0.5], 0x37332f, 0.01, 26, { turn: [UP, 0, 0] });
    turned(a, [[0.05, 0.05], [0.16, 0.02], [0.27, 0]], [0, -0.26, 0.5], 0x4a4540, 22, { turn: [UP, 0, 0] });
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.03, 0.05, [x * 0.34, 0.1 + y * 0.24, 0], BRASS, 0, 8);
    a.at([0, 0.62, 1.5], [UP - 0.08, 0, 0], () => {
      a.lathe(HORN, [0, 0, 0], 0xffffff, 30, { smooth: 70, isOpen: true, paint: true });
      a.ring(0.575, 0.016, [0, 0, 1.02], BRASS, 34, 6);
      a.cylinder(0.11, 0.18, [0, 0, -0.17], IRON, 0.02, 18);
    });
    a.tube([[0, 0.3, 0.95], [0, 0.42, 1.2], [0, 0.3, 1.34]], 0.024, IRON, 8, { smooth: 60 });
    return a;
  },
  shell: () => {
    const a = new Carver(1325, 0.4);
    const hood = (radius: number, color: number, finish = {}) => a.lathe(Array.from({ length: 8 }, (_, i): [number, number] => [Math.max(0, Math.cos((i / 7) * UP) * radius), Math.sin((i / 7) * UP) * radius * 0.92]), [0, 0, 0], color, 26, { smooth: 70, isOpen: true, ...finish });
    a.at([0, -0.5, 1.78], [0.16, 0, 0], () => {
      hood(0.52, 0xffffff, PAINTED);
      hood(0.485, 0xf0dcc0);
      a.ring(0.503, 0.03, [0, 0, 0], CREAM, 30, 7);
      a.cylinder(0.1, 0.03, [0, 0, 0.4], IRON, 0.008, 16);
      a.ball(0.045, [0, -0.2, 0.36], 0xffe2a8, 1, LIT);
    });
    a.tube([[0, 0, 2.05], [0, -0.2, 2.42], [0, -0.44, 2.3]], 0.03, BRASS, 8, { smooth: 60 });
    a.box([0.74, 0.44, 0.05], [0, -0.22, 0.98], OAK, 0.012);
    a.box([0.7, 0.05, 0.3], [0, -0.03, 0.82], WALNUT, 0.01);
    a.box([0.42, 0.34, 0.06], [-0.1, -0.22, 1.035], CREAM, 0.016);
    a.cylinder(0.148, 0.012, [-0.13, -0.22, 1.065], 0x17181d, 0.002, 26);
    a.cylinder(0.045, 0.002, [-0.13, -0.22, 1.077], 0xffffff, 0, 16, PAINTED);
    a.tube([[0.06, -0.12, 1.09], [0.055, -0.26, 1.086], [0, -0.3, 1.08]], 0.005, STEEL, 5);
    for (const [i, tone] of [0xe2603d, 0xf0a63c, 0x5fc6c0].entries()) a.cylinder(0.022, 0.02, [0.24, -0.12 - i * 0.08, 1.005], tone, 0.005, 12);
    return a;
  },
  headphones: () => {
    const a = new Carver(1326, 0);
    a.tube(Array.from({ length: 11 }, (_, i): Vec => [Math.cos((i / 10) * Math.PI) * 0.085, 0, Math.sin((i / 10) * Math.PI) * 0.095]), 0.009, IRON, 6, { smooth: 60 });
    for (const side of SIDES) {
      a.cylinder(0.042, 0.034, [side * 0.085 - 0.017, 0, -0.012], 0xffffff, 0.008, 16, { turn: [0, UP, 0], paint: true });
      a.cylinder(0.036, 0.02, [side * 0.062 - 0.01, 0, -0.012], IRON, 0.008, 14, { turn: [0, UP, 0] });
    }
    return a;
  },
  till: () => {
    const a = new Carver(1327, 0.35);
    a.box([1.9, 0.6, 0.9], [0, 0, 0.45], WALNUT, 0.02);
    for (let row = 0; row < 3; row += 1) along(20, 1.84, (x) => a.box([0.08, 0.012 + a.random() * 0.02, 0.27], [x, -0.305, 0.17 + row * 0.285], any(a, SPINES), 0.002));
    a.box([2.0, 0.72, 0.055], [0, 0, 0.93], OAK, 0.015);
    a.at([0.55, 0.02, 0.96], [0, 0, 0], () => {
      a.box([0.42, 0.36, 0.14], [0, 0, 0.07], BRASS, 0.02);
      a.box([0.38, 0.22, 0.24], [0, 0.05, 0.24], BRASS, 0.04, { turn: [0.3, 0, 0] });
      a.box([0.3, 0.05, 0.12], [0, 0.07, 0.42], IRON, 0.02);
      a.box([0.24, 0.012, 0.07], [0, 0.043, 0.42], 0xfff0c4, 0, LIT);
      for (let i = 0; i < 12; i += 1) a.cylinder(0.014, 0.022, [-0.12 + (i % 4) * 0.08, -0.12 + Math.floor(i / 4) * 0.055, 0.16 + Math.floor(i / 4) * 0.055], i === 11 ? 0xe2603d : CREAM, 0.004, 9);
      a.tube([[0.22, 0, 0.16], [0.3, 0, 0.2], [0.3, -0.06, 0.34]], 0.012, IRON, 6);
      a.ball(0.024, [0.3, -0.07, 0.36], 0xe2603d, 1);
    });
    a.cylinder(0.05, 0.11, [-0.1, -0.12, 0.957], 0x2f7a78, 0.006, 14);
    for (let i = 0; i < 4; i += 1) a.tube([[-0.1 + Math.cos(i * 2) * 0.02, -0.12 + Math.sin(i * 2) * 0.02, 1.0], [-0.1 + Math.cos(i * 2) * 0.05, -0.12 + Math.sin(i * 2) * 0.05, 1.15]], 0.006, any(a, SPINES), 5);
    return a;
  },
  drum: () => {
    const a = new Carver(1328, 0.3);
    for (const side of SIDES) {
      a.box([0.09, 0.09, 1.05], [side * 0.82, -0.18, 0.52], OAK, 0.012, { turn: [0.16, 0, 0] });
      a.box([0.09, 0.09, 1.05], [side * 0.82, 0.18, 0.52], OAK, 0.012, { turn: [-0.16, 0, 0] });
      a.box([0.1, 0.16, 0.16], [side * 0.82, 0, 1.03], WALNUT, 0.02);
    }
    a.box([1.64, 0.5, 0.06], [0, 0, 0.36], WALNUT, 0.012);
    a.box([1.6, 0.05, 0.1], [0, -0.36, 1.03], WALNUT, 0.012);
    for (let i = 0; i < 9; i += 1) a.box([0.1, 0.14, 0.012], [(i - 4) * BARREL.tooth, -0.29, 1.09], STEEL, 0.003, { turn: [0.1, 0, 0] });
    a.cylinder(0.2, 0.05, [-0.42, 0, 0.39], IRON, 0.01, 22);
    a.cylinder(0.155, 0.012, [-0.42, 0, 0.44], 0x17181d, 0.002, 28);
    a.tube([[-0.05, 0.14, 0.4], [-0.05, 0.12, 0.62], [-0.4, 0.02, 0.6], [-0.4, 0.02, 0.47]], 0.014, BRASS, 7);
    for (let i = 0; i < 8; i += 1) a.box([0.33, 0.33, 0.007], [0.45, 0.01, 0.4 + i * 0.008], i % 2 ? CREAM : 0xd8c6a4, 0, { turn: [0, 0, (a.random() - 0.5) * 0.1] });
    return a;
  },
  barrel: () => {
    const a = new Carver(1329, 0.08);
    const lying = { turn: [0, UP, 0] as Vec };
    a.cylinder(BARREL.radius, 1.42, [-0.71, 0, 0], 0xd9b07c, 0.02, 32, lying);
    for (const x of [-0.7, 0.66]) a.cylinder(0.285, 0.04, [x, 0, 0], BRASS, 0.006, 32, lying);
    a.cylinder(0.022, 1.86, [-0.93, 0, 0], IRON, 0, 8, lying);
    a.tube([[0.93, 0, 0], [0.98, 0, 0], [0.98, 0, 0.24], [1.1, 0, 0.24]], 0.018, IRON, 7);
    a.cylinder(0.03, 0.14, [1.04, 0, 0.24], 0xe2603d, 0.01, 12, lying);
    return a;
  },
  pin: () => {
    const a = new Carver(1339, 0);
    a.cylinder(0.011, 0.045, [0, 0, BARREL.radius - 0.008], BRASS, 0.003, 7);
    return a;
  },
  cursor: () => {
    const a = new Carver(1340, 0);
    a.ring(0.032, 0.006, [0, 0, BARREL.radius + 0.006], 0xff7a5c, 16, 5);
    a.ball(0.008, [0, 0, BARREL.radius + 0.06], 0xffe2a8, 1, LIT);
    return a;
  },
  stool: () => {
    const a = new Carver(1341, 0.2);
    a.cylinder(0.18, 0.08, [0, 0, 0.61], 0xffffff, 0.025, 20, { paint: true });
    a.cylinder(0.05, 0.05, [0, 0, 0.56], IRON, 0, 10);
    for (let i = 0; i < 3; i += 1) {
      const [x, y] = [Math.cos((i / 3) * TAU), Math.sin((i / 3) * TAU)];
      a.tube([[x * 0.05, y * 0.05, 0.57], [x * 0.19, y * 0.19, 0.01]], 0.016, OAK, 7);
    }
    a.ring(0.13, 0.009, [0, 0, 0.24], BRASS, 20, 5);
    return a;
  },
  made_here: () => {
    const a = new Carver(1342, 0);
    const length = 4 * RAIL.pitch + 0.06;
    a.box([length, 0.07, 0.03], [0, -0.04, 0], OAK, 0.008);
    a.box([length, 0.012, 0.045], [0, -0.075, 0.02], BRASS, 0.004);
    a.box([length, 0.02, 0.16], [0, -0.012, 0.56], WALNUT, 0.006);
    a.write("OUR CUTS", 0.085, [0, -0.026, 0.52], CREAM, [0, 0, 0], 0.006);
    return a;
  },
  pendant: () => {
    const a = new Carver(1330, 0);
    a.cylinder(0.008, 1.3, [0, 0, 0.16], IRON, 0, 5);
    turned(a, [[0.03, 0.22], [0.1, 0.2], [0.2, 0.155], [0.28, 0.08], [0.32, 0]], [0, 0, 0], 0xffffff, 26, PAINTED);
    a.ball(0.085, [0, 0, 0.03], 0xffe0a0, 2, LIT);
    return a;
  },
  bag: () => {
    const a = new Carver(1331, 0);
    a.box([0.4, 0.08, 0.4], [0, 0, 0.2], 0xffffff, 0.02, PAINTED);
    a.cylinder(0.1, 0.004, [0, -0.041, 0.2], 0x17181d, 0, 20, { turn: [UP, 0, 0] });
    a.cylinder(0.035, 0.004, [0, -0.045, 0.2], 0xffc27a, 0, 14, { turn: [UP, 0, 0] });
    for (const y of [-0.03, 0.03]) a.tube([[-0.11, y, 0.38], [-0.08, y, 0.6], [0.08, y, 0.6], [0.11, y, 0.38]], 0.009, CREAM, 5);
    return a;
  },
  brush: () => {
    const a = new Carver(1332, 0);
    a.box([0.13, 0.045, 0.026], [0, 0, 0.026], WALNUT, 0.01);
    a.box([0.125, 0.04, 0.014], [0, 0, 0.007], IRON);
    return a;
  },
  poster_bin: () => {
    const a = new Carver(1333, 0.2);
    turned(a, [[0.2, 0], [0.24, 0.42], [0.225, 0.42], [0.19, 0.03], [0, 0.03]], [0, 0, 0], 0xb98a5a, 18);
    for (let i = 0; i < 9; i += 1) {
      const turn = i * 2.4;
      const at: Vec = [Math.cos(turn) * 0.045 * Math.sqrt(i), Math.sin(turn) * 0.045 * Math.sqrt(i), 0.05];
      a.cylinder(0.026, 0.66 + a.random() * 0.12, at, any(a, [CREAM, 0xe2603d, 0x2f7a78, 0xf0a63c]), 0.003, 10, { turn: [Math.sin(turn) * -0.12, Math.cos(turn) * 0.12, 0] });
    }
    return a;
  },
  dancer: () => {
    const a = new Carver(1334, 0);
    turned(a, [[0.05, 0], [0.065, 0.1], [0.055, 0.1], [0, 0.09]], [0, 0, 0], 0xe2603d, 14);
    a.tube([[0, 0, 0.09], [0.012, 0, 0.17], [-0.008, 0, 0.26]], 0.008, 0x4d8040, 6, { smooth: 60 });
    for (let i = 0; i < 9; i += 1) a.at([-0.008, 0, 0.28], [0, (i / 9) * TAU, 0], () => a.ball(0.026, [0, 0, 0.055], 0xf5c945, 1, { stretch: [0.8, 0.4, 1.3] }));
    a.ball(0.036, [-0.008, -0.008, 0.28], 0x6f4a33, 1, { stretch: [1, 0.6, 1] });
    for (const side of SIDES) {
      a.ball(0.012, [-0.008 + side * 0.014, -0.03, 0.288], 0x17181d, 1);
      a.leaf(0.09, 0.05, [0, 0, 0.15], [0, side * 1.1, 0], 0x6b9a4c, 0x4d8040, 0);
    }
    return a;
  },
  plant: () => {
    const a = new Carver(1335, 0.2);
    turned(a, [[0.17, 0], [0.24, 0.36], [0.25, 0.4], [0.21, 0.4], [0, 0.36]], [0, 0, 0], 0xffffff, 20, PAINTED);
    for (let i = 0; i < 15; i += 1) {
      const [turn, tilt] = [i * 2.4, 0.35 + (i / 15) * 0.75];
      const length = 0.95 - (i / 15) * 0.35;
      a.at([0, 0, 0.38], [0, 0, turn], () => a.at([0, 0, 0], [0.0, 0, 0], () => {
        const reach: Vec = [0, Math.sin(tilt) * length, Math.cos(tilt) * length];
        a.tube([[0, 0, 0], [0, reach[1] * 0.4, reach[2] * 0.6], reach], 0.008, 0x4d8040, 5);
        a.leaf(0.42, 0.3, reach, [-tilt * 0.5, 0, 0], 0x7fb35a, 0x3f6e42, 0.15);
      }));
    }
    return a;
  },
  rug: () => {
    const a = new Carver(1336, 0);
    for (const [w, d, tone, lift] of [[2.0, 1.3, 0x2f7a78, 0], [1.84, 1.14, CREAM, 0.003], [1.7, 1.0, 0xc4613f, 0.006], [1.3, 0.62, 0xefc27a, 0.009]] as const) a.box([w, d, 0.008], [0, 0, 0.004 + lift], tone);
    return a;
  },
} satisfies Recipes;
