import { Carver } from "../../world/carver.ts";
import { blend, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LEAVES, LIT, OAK, PAINTED, SIDES, STEEL, TAU, TOYS, UP, WALNUT } from "../../world/shopJoinery.ts";
import { stool } from "../../world/pieces/seats.ts";
import type { Recipes } from "../venue.ts";
import { limb, lobe, pelt, TINTED } from "./pelt.ts";
import { BRANCHES, SHELF } from "./sizes.ts";

const SAGE = 0x4a7864;
const TERRACOTTA = 0xd9784e;
const MUSTARD = 0xe6b04a;
const JAR = 0xcfe6e4;

const FISH = [0.6, 0.95, 1, 0.8, 0.45] as const;

function printFish(a: Carver, size: number, at: Vec, color: number): void {
  a.at(at, [0, 0, 0], () => {
    for (const [i, tall] of FISH.entries()) a.box([size / 5, 0.0015, size * 0.46 * tall], [(i / 5 - 0.4) * size, 0, 0], color);
    for (const side of SIDES) a.box([size * 0.24, 0.0015, size * 0.11], [size * 0.55, 0, side * size * 0.09], color, 0, { turn: [0, side * -0.75, 0] });
    a.cylinder(size * 0.05, 0.002, [-size * 0.27, 0, size * 0.05], CREAM, 0, 8, { turn: [UP, 0, 0] });
  });
}

function tin(a: Carver): void {
  a.lathe([[0.046, 0], [0.052, 0.004], [0.052, 0.009], [0.05, 0.012], [0.05, 0.119], [0.052, 0.122], [0.052, 0.127]], [0, 0, 0], 0xffffff, 18, { smooth: 30, paint: true });
  a.lathe([[0.0508, 0.036], [0.0508, 0.094]], [0, 0, 0], CREAM, 18, { isOpen: true });
  a.lathe([[0.054, 0.122], [0.054, 0.137], [0.051, 0.14], [0.047, 0.1405], [0.045, 0.138], [0, 0.138]], [0, 0, 0], STEEL, 18, { smooth: 30, isOpen: true });
  printFish(a, 0.042, [0, -0.0514, 0.068], TERRACOTTA);
  a.print("MENU", 0.011, [0, -0.0512, 0.049], 0x35507a, [0, 0, 0], 0.0009);
}

function sack(a: Carver): void {
  const dark = 0x3b4a50;
  a.box([0.24, 0.13, 0.31], [0, 0, 0.155], 0xffffff, 0.05, PAINTED);
  a.box([0.225, 0.1, 0.05], [0, 0, 0.3], 0xffffff, 0.022, { taper: 0.55, paint: true });
  a.box([0.225, 0.03, 0.035], [0, 0, 0.335], dark, 0.006);
  a.tube([[-0.1, -0.016, 0.334], [0.1, -0.016, 0.334]], 0.0025, CREAM, 3);
  for (const x of SIDES) a.tube([[x * 0.112, -0.03, 0.05], [x * 0.121, -0.012, 0.16], [x * 0.106, -0.02, 0.29]], 0.004, dark, 5, { smooth: 70 });
  a.box([0.17, 0.008, 0.17], [0, -0.063, 0.165], CREAM, 0.003);
  a.box([0.17, 0.0095, 0.03], [0, -0.0635, 0.236], dark, 0.002);
  a.print("SUPPER", 0.02, [0, -0.07, 0.236], CREAM, [0, 0, 0], 0.0016);
  a.ball(0.03, [0, -0.066, 0.14], TERRACOTTA, 2, { stretch: [1.12, 0.12, 0.88] });
  for (const [x, up] of [[-0.036, 0.166], [-0.013, 0.182], [0.013, 0.182], [0.036, 0.166]] as const) a.ball(0.0115, [x, -0.066, up], TERRACOTTA, 1, { stretch: [0.8, 0.3, 1.1] });
  a.print("4 KG", 0.013, [0.045, -0.068, 0.096], dark, [0, 0, 0], 0.0011);
}

function bear(a: Carver): void {
  const [fur, pale] = [0xffffff, 0xf3dcc0];
  pelt(a, [lobe([0, 0, 0.052], [0.05, 0.043, 0.054]), lobe([0, -0.004, 0.13], [0.046, 0.041, 0.041], 0.012), lobe([0, -0.04, 0.119], [0.02, 0.015, 0.0165], 0.012), ...SIDES.map((side) => limb([side * 0.042, -0.01, 0.084], [side * 0.066, -0.032, 0.05], 0.017, 0.018, 0.012)), ...SIDES.map((side) => limb([side * 0.026, -0.02, 0.02], [side * 0.04, -0.072, 0.02], 0.022, 0.02, 0.012)), ...SIDES.map((side) => lobe([side * 0.037, 0.002, 0.167], [0.0175, 0.009, 0.0175], 0.008))], { from: [0, 0, -0.004], to: [0, 0, 0.182], girth: 0.075, rows: 22, columns: 22 }, ([x, y, z]) => (y < -0.03 && Math.hypot(x, z - 0.119) < 0.021 ? pale : y < -0.03 && Math.hypot(x, z - 0.055) < 0.028 ? pale : TINTED));
  a.ball(0.0062, [0, -0.0555, 0.126], 0x3a2a24, 1, { stretch: [1.4, 0.6, 0.9] });
  a.tube([[-0.009, -0.0545, 0.1105], [0, -0.0565, 0.1145], [0.009, -0.0545, 0.1105]], 0.0011, 0x3a2a24, 3);
  for (const side of SIDES) a.ball(0.0052, [side * 0.0175, -0.041, 0.137], 0x1c1a20, 1, { code: LACQUER_CODE });
  a.tube([[0, -0.044, 0.028], [0, -0.0455, 0.055], [0, -0.04, 0.083]], 0.0012, blend(fur, 0x6a4a3a, 0.6), 3);
}

function bone(a: Carver, color: number): void {
  a.cylinder(0.014, 0.13, [-0.065, 0, 0.02], color, 0, 8, { turn: [0, UP, 0] });
  for (const x of SIDES) for (const y of SIDES) a.ball(0.021, [x * 0.07, y * 0.015, 0.02], color, 1);
}

const wisp = (a: Carver, [x, y, z]: Vec): Vec[] => [[x, y, z], [x + (a.random() - 0.5) * 0.12, y + (a.random() - 0.5) * 0.12, z + (a.random() - 0.5) * 0.04]];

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

function tillMachine(a: Carver): void {
  const [shell, key] = [0xe8dcc6, 0xfaf4e8];
  a.box([0.42, 0.38, 0.11], [0, 0, 0.066], shell, 0.012);
  a.box([0.37, 0.006, 0.075], [0, -0.19, 0.062], 0x4a4038);
  a.box([0.36, 0.012, 0.066], [0, -0.194, 0.062], shell, 0.005);
  a.cylinder(0.0085, 0.006, [0, -0.2, 0.074], BRASS, 0.002, 12, { turn: [UP, 0, 0] });
  a.box([0.09, 0.01, 0.012], [0, -0.203, 0.046], STEEL, 0.004);
  for (const x of SIDES) for (const y of SIDES) a.cylinder(0.014, 0.012, [x * 0.18, y * 0.16, 0], 0x2b2624, 0.003, 10);
  a.box([0.4, 0.3, 0.09], [0, 0.03, 0.15], TERRACOTTA, 0.02, { taper: 0.94 });
  a.at([-0.075, -0.045, 0.2], [0.34, 0, 0], () => {
    a.box([0.2, 0.17, 0.012], [0, 0, 0], 0x6b3a28, 0.004);
    for (let i = 0; i < 15; i += 1) a.box([0.03, 0.036, 0.016], [-0.076 + (i % 5) * 0.038, 0.052 - Math.floor(i / 5) * 0.05, 0.01], i % 5 === 4 ? (i > 9 ? 0x5aa36a : MUSTARD) : key);
  });
  a.at([0.12, 0.0, 0.195], [0, 0, 0], () => {
    a.box([0.09, 0.1, 0.03], [0, 0.02, 0.01], 0x6b3a28, 0.008);
    a.cylinder(0.034, 0.07, [-0.035, 0.03, 0.04], 0xfdf6e6, 0.002, 18, { turn: [0, UP, 0] });
    a.tube([[0, -0.005, 0.044], [0, -0.026, 0.062], [0, -0.044, 0.1], [0, -0.03, 0.13]], 0.002, 0xfdf6e6, 4);
    a.box([0.064, 0.002, 0.075], [0, -0.036, 0.085], 0xfdf6e6, 0, { turn: [0.32, 0, 0] });
    for (let i = 0; i < 4; i += 1) a.box([0.045 - (i % 2) * 0.015, 0.002, 0.003], [-0.004, -0.0395 + i * -0.004, 0.068 + i * 0.012], 0x6b7a86, 0, { turn: [0.32, 0, 0] });
  });
  a.cylinder(0.018, 0.1, [-0.06, 0.12, 0.18], IRON, 0.004, 12);
  a.at([-0.06, 0.11, 0.33], [-0.2, 0, 0], () => {
    a.box([0.26, 0.035, 0.12], [0, 0, 0], IRON, 0.012);
    a.box([0.23, 0.006, 0.09], [0, -0.018, 0], 0x143028, 0.002);
    a.print("GOOD BOY", 0.032, [0, -0.023, 0.018], 0x8fe6b0, [0, 0, 0], 0.0022, LIT);
    a.print("3.50", 0.028, [0.06, -0.023, -0.022], 0xffd27a, [0, 0, 0], 0.002, LIT);
  });
  a.tube([[0.16, 0.18, 0.1], [0.2, 0.24, 0.02], [0.28, 0.27, 0.006], [0.42, 0.3, -0.08]], 0.005, IRON, 6, { smooth: 80 });
}

function glassJar(a: Carver): void {
  a.lathe([[0, 0.004], [0.098, 0.004], [0.108, 0.012], [0.104, 0.02]], [0, 0, 0], JAR, 18, { smooth: 70, isOpen: true });
  for (const up of [0.022, 0.236]) a.ring(0.108, 0.0042, [0, 0, up], JAR, 18, 4);
  for (let i = 0; i < 4; i += 1) a.tube([[Math.cos(i * UP + 0.5) * 0.108, Math.sin(i * UP + 0.5) * 0.108, 0.02], [Math.cos(i * UP + 0.5) * 0.108, Math.sin(i * UP + 0.5) * 0.108, 0.24]], 0.0022, 0xf4ffff, 5);
  a.ring(0.1, 0.0075, [0, 0, 0.25], JAR, 18, 5);
  a.ring(0.111, 0.0024, [0, 0, 0.2], 0xc9a06a, 18, 4);
  a.at([0, -0.118, 0.165], [0, 0.12, 0], () => {
    a.box([0.07, 0.003, 0.042], [0, 0, 0], 0xf3e2bd, 0.001);
    a.print("FOUND", 0.015, [0, -0.003, 0.004], 0x5a4632, [0, 0, 0], 0.0012);
  });
}

export const FURNITURE = {
  till: () => {
    const a = new Carver(4601, 0.35);
    a.box([1.6, 0.46, 0.1], [0, 0.02, 0.05], 0x3b2d25);
    a.box([1.7, 0.52, 0.8], [0, 0, 0.5], WALNUT, 0.014);
    along(5, 1.62, (x) => {
      a.box([0.3, 0.02, 0.66], [x, -0.262, 0.5], blend(SAGE, 0x3d6654, a.random() * 0.5), 0.008);
      a.box([0.23, 0.014, 0.56], [x, -0.273, 0.5], blend(SAGE, 0x5f8f78, a.random()), 0.012);
    });
    a.box([1.8, 0.64, 0.05], [0, 0, 0.94], OAK, 0.018);
    a.box([1.72, 0.012, 0.014], [0, -0.322, 0.94], BRASS, 0.004);
    a.at([0.42, 0.03, 0.965], [0, 0, 0], () => tillMachine(a));
    a.at([-0.52, -0.05, 0.965], [0, 0, 0], () => glassJar(a));
    a.at([0.02, -0.16, 0.966], [0, 0, 0.3], () => a.good("bell", () => {
      a.cylinder(0.052, 0.012, [0, 0, 0], IRON, 0, 16);
      a.lathe([[0.046, 0.014], [0.047, 0.02], [0.041, 0.037], [0.022, 0.051], [0.008, 0.055], [0, 0.056]], [0, 0, 0], BRASS, 14, { smooth: 70 });
      a.cylinder(0.006, 0.014, [0, 0, 0.055], STEEL, 0.002, 10);
    }));
    a.at([0.0, 0.12, 0.965], [0, 0, -0.35], () => {
      a.box([0.15, 0.21, 0.008], [0, 0, 0.004], 0x8a5a3a, 0.003);
      a.box([0.132, 0.185, 0.005], [0, -0.004, 0.01], 0xfdf6e6, 0.001);
      for (let i = 0; i < 6; i += 1) a.quad(0.1 - (i % 3) * 0.018, 0.004, [-0.004 - (i % 3) * 0.009, 0.062 - i * 0.024, 0.0132], 0x8fa3b0, { turn: [-UP, 0, 0] });
      a.box([0.05, 0.018, 0.01], [0, 0.098, 0.014], STEEL, 0.003);
      a.tube([[0.05, -0.08, 0.018], [0.075, 0.05, 0.018]], 0.0036, 0xe0a030, 6);
    });
    return a;
  },
  food_bar: () => {
    const a = new Carver(4602, 0.35);
    a.box([1.62, 0.44, 0.1], [0, 0.02, 0.05], 0x3b2d25);
    a.box([1.7, 0.5, 0.68], [0, 0, 0.43], WALNUT, 0.014);
    along(4, 1.66, (x) => {
      a.box([0.395, 0.02, 0.6], [x, -0.254, 0.43], blend(SAGE, 0x3d6654, a.random() * 0.5), 0.008);
      a.box([0.31, 0.014, 0.48], [x, -0.265, 0.42], blend(SAGE, 0x5f8f78, a.random()), 0.012);
      a.cylinder(0.011, 0.02, [x + 0.12, -0.27, 0.66], BRASS, 0.004, 12, { turn: [UP, 0, 0] });
    });
    a.box([1.8, 0.6, 0.045], [0, 0, 0.795], OAK, 0.016);
    a.box([1.7, 0.035, 0.66], [0, 0.262, 1.13], WALNUT, 0.012);
    along(5, 1.62, (x) => a.box([0.316, 0.012, 0.6], [x, 0.242, 1.13], blend(OAK, 0xcfa06c, a.random()), 0.004));
    a.box([1.78, 0.09, 0.035], [0, 0.23, 1.47], OAK, 0.01);
    a.print("HELP YOURSELF", 0.092, [0, 0.228, 1.33], 0x5a3b28, [0, 0, 0], 0.0062);
    along(4, 1.6, (x, i) => {
      for (const side of SIDES) {
        a.box([0.34, 0.016, 0.13], [x, side * 0.192, 0.882], blend(OAK, CREAM, 0.35), 0.005);
        a.box([0.016, 0.4, 0.13], [x + side * 0.165, 0, 0.882], blend(OAK, CREAM, 0.25), 0.005);
      }
      a.box([0.31, 0.37, 0.03], [x, 0, 0.92], [0xe08a38, 0x4a7038, 0xc0a066, 0xd9cdb8][i]!);
    });
    for (let i = 0; i < 46; i += 1) a.quad(0.024 + a.random() * 0.014, 0.022, [-0.6 + (a.random() - 0.5) * 0.28, (a.random() - 0.5) * 0.33, 0.937 + a.random() * 0.012], any(a, [0xf0913c, 0xd8483a, 0xf0c04c, 0xe6a05a]), { turn: [-UP + (a.random() - 0.5) * 0.7, 0, a.random() * 3] });
    for (let i = 0; i < 12; i += 1) a.leaf(0.12 + a.random() * 0.05, 0.07, [-0.2 + (a.random() - 0.5) * 0.16, (a.random() - 0.5) * 0.2, 0.93], [a.random() * 0.5, 0, a.random() * TAU], any(a, [0xa9cc62, 0x7fae52, 0xc5dc8a]), 0xe6f0c0, 0);
    for (let i = 0; i < 26; i += 1) a.ball(0.0125, [0.2 + (a.random() - 0.5) * 0.28, (a.random() - 0.5) * 0.33, 0.938 + a.random() * 0.01], any(a, [0x3a332c, 0xe6d3a0, 0xc99a5a, 0xf2e6c8]), 1, { stretch: [0.6, 1.3, 0.5], turn: [0, 0, a.random() * 3] });
    a.at([0.28, -0.08, 0.955], [0.25, 0, 0.7], () => {
      a.lathe([[0.034, 0], [0.036, 0.05], [0.033, 0.05], [0.03, 0.004], [0, 0.004]], [0, 0, 0], STEEL, 16, { turn: [UP, 0, 0], stretch: [1, 0.7, 1], smooth: 40 });
      a.tube([[0, 0.002, 0.004], [0, 0.05, 0.012], [0, 0.11, 0.02]], 0.008, WALNUT, 8, { smooth: 80 });
    });
    a.box([0.3, 0.36, 0.012], [0.6, 0, 0.938], 0xb8c8d4, 0.004);
    return a;
  },
  flakes: () => {
    const a = new Carver(4603, 0);
    a.good("tin", () => tin(a));
    return a;
  },
  lettuce: () => {
    const a = new Carver(4604, 0);
    a.good("lettuce", () => {
      a.ball(0.043, [0, 0, 0.052], 0xdceba6, 2, { rough: 0.1 });
      for (let i = 0; i < 9; i += 1) {
        const [turn, layer] = [i * 2.4, i / 8];
        const size = 0.034 + layer * 0.018;
        const tone = blend(0xc9e08a, 0x5f9440, layer * 0.8);
        a.at([Math.sin(turn) * (0.016 + layer * 0.026), Math.cos(turn) * (0.016 + layer * 0.026), 0.058 - layer * 0.02], [0.2 + layer * 0.5, 0, -turn], () => {
          a.ball(size, [0, 0, 0], tone, 2, { stretch: [1.1, 0.24, 1.15], rough: 0.17 });
          a.tube([[0, size * 0.1, -size], [0, size * 0.27, 0], [0, size * 0.22, size * 0.95]], 0.0022, 0xeaf4c4, 3);
        });
      }
      a.cylinder(0.014, 0.012, [0, 0, 0.002], 0xe6dfc0, 0.003, 9);
    });
    return a;
  },
  seeds: () => {
    const a = new Carver(4605, 0);
    a.good("jar", () => {
      a.lathe([[0.046, 0], [0.052, 0.006], [0.052, 0.088], [0.044, 0.102]], [0, 0, 0], 0xd8c08a, 16, { smooth: 40 });
      for (let i = 0; i < 16; i += 1) a.ball(0.009, [Math.sin(i * 2.4) * 0.05, Math.cos(i * 2.4) * 0.05, 0.012 + (i / 16) * 0.074], [0x3a332c, 0xf2e6c8, 0xb8763a, 0xe6b04a][i % 4]!, 1, { stretch: [0.7, 0.7, 1.35], turn: [i, i * 2, 0] });
      a.ring(0.045, 0.004, [0, 0, 0.102], JAR, 16, 4);
      a.lathe([[0.041, 0.1], [0.045, 0.108], [0.043, 0.126], [0.036, 0.13], [0, 0.13]], [0, 0, 0], 0xb98a5a, 16, { smooth: 40, isOpen: true });
      a.ring(0.049, 0.0018, [0, 0, 0.096], 0xc9a06a, 20, 4);
      a.at([0.02, -0.0545, 0.05], [0, 0.16, 0.35], () => {
        a.box([0.042, 0.002, 0.026], [0, 0, 0], 0xf3e2bd, 0.0006);
        a.print("SEEDS", 0.0085, [0, -0.002, 0], 0x5a4632, [0, 0, 0], 0.0007);
      });
    });
    return a;
  },
  comb: () => {
    const a = new Carver(4606, 0);
    a.good("tool", () => {
      a.plate(Array.from({ length: 20 }, (_, i): [number, number] => [Math.cos((i / 20) * TAU) * 0.035, Math.sin((i / 20) * TAU) * 0.062]), 0.016, [0, 0, 0.024], 0xb98a5a, 0.005);
      a.plate(Array.from({ length: 20 }, (_, i): [number, number] => [Math.cos((i / 20) * TAU) * 0.029, Math.sin((i / 20) * TAU) * 0.055]), 0.004, [0, 0, 0.02], 0x8a3d4a, 0.001);
      a.tube([[0, 0.055, 0.032], [0, 0.09, 0.034], [0, 0.13, 0.031], [0, 0.172, 0.034]], 0.0105, 0xb98a5a, 10, { smooth: 70 });
      a.ball(0.0125, [0, 0.172, 0.034], 0xb98a5a, 2);
      a.ring(0.0112, 0.002, [0, 0.078, 0.0335], BRASS, 14, 5, [UP, 0, 0]);
      a.ring(0.009, 0.0016, [0, 0.19, 0.034], 0xd4544a, 12, 4, [0, UP, 0]);
      for (let row = 0; row < 6; row += 1) for (let i = 0; i < 4; i += 1) {
        const [x, y] = [(i - 1.5) * 0.012 + (row % 2) * 0.004, (row - 2.5) * 0.0175];
        if ((x / 0.027) ** 2 + (y / 0.052) ** 2 < 1) a.tube([[x, y, 0.021], [x, y, 0.001]], 0.002, 0xf6ecd4, 3);
      }
      a.ball(0.012, [0.006, -0.02, 0.006], 0xe9b777, 1, { stretch: [1.6, 0.7, 0.4], rough: 0.4 });
    });
    return a;
  },
  tree: () => {
    const a = new Carver(4607, 0.6);
    const bark = 0x8a6547;
    a.lathe([[0.36, 0], [0.38, 0.06], [0.36, 0.3], [0.34, 0.32], [0.315, 0.31], [0.31, 0.27]], [0, 0, 0], TERRACOTTA, 20, { isOpen: true });
    a.cylinder(0.312, 0.02, [0, 0, 0.265], 0x4a3a2c, 0, 18);
    a.tube([[0, 0, 0.2], [0.05, 0.02, 0.8], [-0.03, 0, 1.4], [0.04, -0.03, 2.0], [0, 0, 2.62]], 0.062, bark, 13, { smooth: 80 });
    for (const [x, up, z] of BRANCHES) {
      const from = up - 0.34;
      a.tube([[0, 0, from], [x * 0.45, -z * 0.45, from + 0.16], [x, -z, up - 0.017], [x * 1.42, -z * 1.42, up + 0.0]], 0.017, bark, 8, { smooth: 80 });
      for (let i = 0; i < 5; i += 1) {
        const share = 1.15 + a.random() * 0.45;
        a.leaf(0.24 + a.random() * 0.12, 0.11, [x * share, -z * share, up + 0.02], [a.random() * 0.9 - 0.2, 0, a.random() * TAU], any(a, LEAVES), 0x3f6e42, 1);
      }
    }
    for (let i = 0; i < 16; i += 1) a.leaf(0.3 + a.random() * 0.16, 0.12, [0, 0, 2.56 + a.random() * 0.1], [a.random() * 0.9, 0, i * 2.4], any(a, LEAVES), 0x3f6e42, 1);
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
    a.print("PROFESSOR", 0.05, [0, -0.044, 0.98], 0x3a4a60, [0, 0, 0], 0.004);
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
    for (const x of SIDES) a.box([0.035, 0.36, 1.9], [x * (w / 2), 0, 0.95], OAK, 0.008);
    a.box([w, 0.016, 1.8], [0, 0.17, 0.95], 0x6b8f7c);
    for (const up of [0.08, ...boards, 1.88]) {
      a.box([w - 0.03, 0.34, 0.028], [0, 0, up - 0.014], OAK, 0.005);
      a.box([w - 0.03, 0.008, 0.032], [0, -0.174, up - 0.012], BRASS);
    }
    a.box([w + 0.08, 0.42, 0.03], [0, 0, 1.905], WALNUT, 0.01);
    return a;
  },
  sack: () => {
    const a = new Carver(4624, 0.1);
    a.good("sack", () => sack(a));
    return a;
  },
  ball: () => {
    const a = new Carver(4625, 0.05);
    a.good("toy_ball", () => {
      a.ball(0.056, [0, 0, 0.056], 0xffffff, 3, PAINTED);
      for (const turn of [0, UP]) a.ring(0.0555, 0.0032, [0, 0, 0.056], CREAM, 20, 4, [turn, 0.5, 0]);
    });
    return a;
  },
  bear: () => {
    const a = new Carver(4626, 0.1);
    a.good("plush", () => bear(a));
    return a;
  },
  treats: () => {
    const a = new Carver(4627, 0.1);
    a.good("box", () => {
      a.box([0.24, 0.16, 0.19], [0, 0, 0.095], 0xffffff, 0.004, PAINTED);
      a.box([0.242, 0.162, 0.035], [0, 0, 0.172], CREAM, 0.004);
      a.box([0.17, 0.004, 0.09], [0, -0.081, 0.085], CREAM);
      a.at([0, -0.079, 0.088], [UP, 0, 0], () => bone(a, TERRACOTTA));
    });
    return a;
  },
  pet_bed: () => {
    const a = new Carver(4611, 0.2);
    a.good("cushion", () => {
      a.lathe([[0.31, 0], [0.35, 0.03], [0.36, 0.09], [0.335, 0.155], [0.285, 0.165], [0.25, 0.13], [0.235, 0.07]], [0, 0, 0], 0xffffff, 22, { smooth: 80, paint: true, isOpen: true });
      a.lathe([[0, 0.085], [0.12, 0.09], [0.2, 0.075], [0.25, 0.05]], [0, 0, 0], CREAM, 18, { smooth: 80, isOpen: true });
      a.ring(0.318, 0.005, [0, 0, 0.162], CREAM, 22, 4);
      a.ball(0.011, [0, 0, 0.09], TERRACOTTA, 1, { stretch: [1, 1, 0.5] });
      for (let i = 0; i < 8; i += 1) a.tube([[0.02, 0, 0.0915], [0.1, 0, 0.0905], [0.19, 0, 0.079]].map(([x, , up]): Vec => [Math.cos(i * 0.785) * x!, Math.sin(i * 0.785) * x!, up!]), 0.0022, 0xe6d6ba, 4);
      a.at([0.07, -0.05, 0.088], [0, 0, 0.6], () => bone(a, 0xf0dfc2));
    });
    return a;
  },
  toy_basket: () => {
    const a = new Carver(4612, 0.2);
    a.lathe([[0.2, 0], [0.22, 0.1], [0.24, 0.2], [0.25, 0.3], [0.232, 0.3], [0.2, 0.06], [0, 0.05]], [0, 0, 0], 0xb98a4c, 20, { smooth: 40 });
    for (const up of [0.05, 0.11, 0.17, 0.23, 0.295]) a.ring(0.207 + up * 0.15, 0.0115, [0, 0, up], 0x94672f, 20, 4);
    for (const side of SIDES) a.tube([[side * 0.24, -0.06, 0.29], [side * 0.29, -0.05, 0.36], [side * 0.29, 0.05, 0.36], [side * 0.24, 0.06, 0.29]], 0.011, 0x94672f, 5, { smooth: 80 });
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
    for (let i = 0; i < 26; i += 1) a.tube(wisp(a, [(a.random() - 0.5) * 0.5, (a.random() - 0.5) * 0.36, 0.03 + a.random() * 0.3]), 0.004, any(a, [0xf0d698, 0xcfa95c, 0xf5e2b0]), 3);
    return a;
  },
  express_sign: () => {
    const a = new Carver(4615, 0);
    a.box([0.92, 0.04, 0.44], [0, -0.02, 0], IRON, 0.012);
    a.box([0.86, 0.012, 0.38], [0, -0.04, 0], 0x1f2a35);
    a.print("EXPRESS", 0.085, [0, -0.052, 0.115], 0xffc45a, [0, 0, 0], 0.0055, LIT);
    a.print("CURTAIN  12", 0.05, [0, -0.052, 0.005], CREAM, [0, 0, 0], 0.003);
    a.print("WINDOW   6", 0.05, [0, -0.052, -0.07], CREAM, [0, 0, 0], 0.003);
    a.print("ON TIME", 0.036, [0, -0.052, -0.145], 0x8fd06a, [0, 0, 0], 0.0028);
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
    for (const [i, letter] of [..."MOSS"].entries()) a.at([0, 0, 0], [0, 0, (i - 1.5) * 0.3], () => a.print(letter, 0.034, [0, -0.1155, 0.028], CREAM, [0.5, 0, 0], 0.003));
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
