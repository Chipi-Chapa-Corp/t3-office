import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, IRON, LEAVES, OAK, plank, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY, scattered } from "../kitchen/ingredients.ts";

const JUTE = [0xc9a877, 0xb8945f, 0xd6b98b] as const;
const SHINY = { code: CHROME_CODE } as const;
export const SACK = { wide: 0.72, deep: 0.46, high: 0.24 } as const;

const NAMES = [["BRASIL", 0x3f6148], ["KENYA", 0xa8352b], ["JAVA", 0x35507a]] as const;

const lyingSack = (origin: number) => (): Carver => {
  const a = new Carver(1841 + origin, 0.25);
  const [name, color] = NAMES[origin]!;
  const { wide, deep, high } = SACK;
  const [rows, columns] = [16, 20];
  const surface = Array.from({ length: rows + 1 }, (_, row) => {
    const u = row / rows * 2 - 1;
    const plump = (1 - Math.abs(u) ** 5) ** 0.45;
    return Array.from({ length: columns + 1 }, (__, i): Vec => {
      const angle = (i / columns) * TAU;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const wrinkle = 1 + 0.018 * Math.sin(angle * 7 + row * 1.3 + origin) + 0.02 * Math.sin(row * 2.2 + angle * 2);
      const upward = Math.sign(s) * Math.abs(s) ** 0.7;
      return [u * (wide / 2) * (1 - 0.05 * Math.abs(s)), Math.sign(c) * Math.abs(c) ** 0.65 * (deep / 2) * (0.62 + 0.38 * plump) * wrinkle, high / 2 + upward * (high / 2) * (0.12 + 0.88 * plump) * (s > 0 ? wrinkle : 1)];
    });
  });
  a.sheet(surface, [0, 0, high / 2], (row, column) => ({ color: blend(JUTE[(row + column) % 2]!, JUTE[2], a.random() * 0.5) }), 70);
  for (const side of SIDES) {
    const seam = Array.from({ length: 15 }, (_, i): Vec => [side * (wide / 2 + 0.004 + (i % 2) * 0.005), (i / 14 - 0.5) * deep * 0.66, high / 2 + (i % 2 ? 0.01 : -0.01)]);
    a.tube(seam, 0.004, 0xefe0bd, 4);
    for (const y of SIDES) a.lathe([[0.016, 0], [0.03, 0.03], [0.022, 0.055], [0.006, 0.062]], [side * (wide / 2 - 0.02), y * deep * 0.34, high / 2], JUTE[1], 9, { turn: [0, side * UP, y * side * 0.5], isOpen: true });
  }
  a.print(name, 0.095, [0, 0, high + 0.0055], color, [-UP, 0, 0], 0.0075);
  a.print(`NO ${3 + origin * 4}`, 0.04, [0.2, -0.12, high + 0.002], color, [-UP, 0, 0], 0.0036);
  a.print(name, 0.07, [0, -deep / 2 - 0.0085, high / 2 + 0.01], color, [0, 0, 0], 0.006);
  return a;
};

const openSack = (): Carver => {
  const a = new Carver(1845, 0.25);
  const profile = [[0, 0.88], [0.03, 1], [0.2, 1.08], [0.4, 1.04], [0.56, 0.98], [0.6, 1.1], [0.57, 1.2], [0.5, 1.17]] as const;
  a.sheet(profile.map(([z, grown], row) => Array.from({ length: 25 }, (_, i): Vec => {
    const angle = (i / 24) * TAU;
    const crumple = 1 + (row > 0 ? 0.03 : 0) * Math.sin(angle * 5 + row * 1.9) + 0.012 * Math.sin(angle * 11 + row);
    return [Math.cos(angle) * 0.235 * grown * crumple, Math.sin(angle) * 0.2 * grown * crumple, z + 0.012 * Math.sin(angle * 4 + row)];
  })), null, (row, column) => ({ color: blend(JUTE[(row + column) % 2]!, JUTE[2], a.random() * 0.5) }), 75);
  a.at([0, 0, 0.5], [0, 0, 0], () => {
    a.lathe([[0.22, 0], [0.17, 0.035], [0.09, 0.062], [0, 0.07]], [0, 0, 0], 0x9aa268, 26, { isOpen: true, smooth: 80 });
    scattered(a, 90, 0.2, (x, y) => {
      const away = Math.hypot(x, y);
      a.ball(0.0145, [x, y, 0.074 - away * away * 1.7], blend(0xa8b072, 0x87935a, a.random()), 1, { stretch: [1.3, 0.95, 0.65], turn: [(a.random() - 0.5) * 1.2, (a.random() - 0.5) * 1.2, a.random() * TAU] });
    });
    a.at([0.06, -0.05, 0.085], [0.5, 0, 0.7], () => {
      a.lathe([[0.045, 0], [0.052, 0.07], [0.054, 0.13]], [0, 0, 0], STEEL, 16, { ...SHINY, isOpen: true });
      a.lathe([[0.05, 0.07], [0.043, 0.002], [0, 0.002]], [0, 0, 0], 0x8a9094, 16, { isOpen: true });
      a.lathe([[0.013, -0.1], [0.016, -0.05], [0.011, 0]], [0, 0, 0], WALNUT, 10, GLOSSY);
    });
  });
  return a;
};

const pallet = (): Carver => {
  const a = new Carver(1846, 0.25);
  for (const y of [-0.4, 0, 0.4]) {
    a.box([1.5, 0.1, 0.02], [0, y, 0.01], blend(OAK, 0x8a6a48, a.random()), 0.003);
    for (const x of [-0.68, 0, 0.68]) a.box([0.13, 0.1, 0.075], [x, y, 0.0575], blend(OAK, 0x7a5a3c, a.random()), 0.004);
  }
  for (let i = 0; i < 9; i += 1) {
    const x = -0.69 + i * 0.1725;
    a.box([0.12, 0.96, 0.022], [x, 0, 0.106], blend(OAK, 0x8a6a48, a.random()), 0.004);
    for (const y of [-0.4, 0.4]) a.lathe([[0.006, 0], [0, 0.0014]], [x + 0.02, y, 0.117], IRON, 6, { isOpen: true });
  }
  return a;
};

const mill = (): Carver => {
  const a = new Carver(1847, 0.2);
  const red = 0xa3312a;
  a.box([0.3, 0.26, 0.02], [0, 0, 0.01], WALNUT, 0.006, GLOSSY);
  a.box([0.24, 0.2, 0.13], [0, 0, 0.085], red, 0.016, GLOSSY);
  a.box([0.17, 0.02, 0.08], [0, -0.1, 0.08], WALNUT, 0.006, GLOSSY);
  a.ball(0.013, [0, -0.118, 0.08], BRASS, 2, SHINY);
  a.lathe([[0.11, 0.15], [0.07, 0.18], [0.055, 0.24], [0.085, 0.31], [0.08, 0.36], [0.05, 0.38]], [0, 0, 0], red, 26, { ...GLOSSY, isOpen: true });
  a.ring(0.087, 0.006, [0, 0, 0.312], BRASS, 26, 6);
  a.lathe([[0.045, 0.38], [0.055, 0.4], [0.125, 0.5], [0.13, 0.51], [0.12, 0.51], [0.04, 0.4]], [0, 0, 0], BRASS, 28, { ...SHINY, isOpen: true });
  a.lathe([[0.108, 0], [0, 0.03]], [0, 0, 0.475], 0x5b3421, 22, { isOpen: true });
  scattered(a, 34, 0.1, (x, y) => a.ball(0.0125, [x, y, 0.505 - Math.hypot(x, y) * 0.27], blend(0x5b3421, 0x3f2418, a.random()), 1, { stretch: [1.3, 0.95, 0.65], turn: [a.random(), a.random(), a.random() * TAU] }));
  a.cylinder(0.016, 0.44, [-0.22, 0, 0.27], IRON, 0.002, 12, { turn: [0, UP, 0] });
  for (const side of SIDES) a.at([side * 0.2, 0, 0.27], [0, 0, 0], () => {
    a.ring(0.19, 0.014, [0, 0, 0], red, 40, 8, [0, UP, 0]);
    a.ring(0.19, 0.005, [side * 0.013, 0, 0], BRASS, 40, 5, [0, UP, 0]);
    a.lathe([[0.034, -0.016], [0.036, 0], [0.034, 0.016], [0, 0.02]], [0, 0, 0], red, 16, { ...GLOSSY, turn: [0, side * UP, 0] });
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * TAU;
      a.tube([[0, Math.cos(angle) * 0.03, Math.sin(angle) * 0.03], [side * 0.008, Math.cos(angle + 0.18) * 0.11, Math.sin(angle + 0.18) * 0.11], [0, Math.cos(angle) * 0.182, Math.sin(angle) * 0.182]], 0.0095, red, 7, GLOSSY);
    }
  });
  a.cylinder(0.008, 0.075, [0.21, 0.13, 0.4], WALNUT, 0.003, 10, { ...GLOSSY, turn: [0, UP, 0] });
  return a;
};

const packingBench = (): Carver => {
  const a = new Carver(1848, 0.35);
  for (const y of [-0.2, 0, 0.2]) plank(a, [1.9, 0.195, 0.05], [0, y, 0.865], blend(OAK, 0x8f6238, a.random() * 0.6));
  for (const x of SIDES) for (const y of SIDES) a.box([0.075, 0.075, 0.84], [x * 0.86, y * 0.24, 0.42], WALNUT, 0.008, GLOSSY);
  for (const y of SIDES) a.box([1.66, 0.03, 0.1], [0, y * 0.245, 0.78], WALNUT, 0.006, GLOSSY);
  for (let i = 0; i < 6; i += 1) a.box([1.72, 0.085, 0.022], [0, -0.235 + i * 0.094, 0.24], blend(OAK, 0x8f6238, a.random() * 0.6), 0.004);
  a.cylinder(0.055, 0.46, [0.42, 0.18, 0.97], 0xb98d5c, 0.004, 20, { turn: [0, UP, 0] });
  for (const x of [0.4, 0.9]) a.box([0.016, 0.1, 0.13], [x, 0.18, 0.94], IRON, 0.004, GLOSSY);
  a.quad(0.44, 0.24, [0.65, 0.06, 0.8925], 0xc79d6c, { turn: [-UP, 0, 0] });
  return a;
};

const twine = (): Carver => {
  const a = enlarged(1849, 0.04);
  for (let i = 0; i < 9; i += 1) a.ring(0.026 + 0.012 * Math.sin((i / 8) * Math.PI), 0.0052, [0, 0, 0.006 + i * 0.0085], i % 2 ? 0xd9bb84 : 0xc6a469, 18, 6, [0.12 * (i % 2 ? 1 : -1), 0.08, 0]);
  a.tube([[0.03, 0, 0.004], [0.06, -0.02, 0.003], [0.09, 0.01, 0.003], [0.12, -0.012, 0.003]], 0.0024, 0xd9bb84, 5);
  return a;
};

const farmBench = (): Carver => {
  const a = new Carver(1850, 0.3);
  for (const y of [-0.1, 0.1]) plank(a, [1.7, 0.185, 0.045], [0, y, 0.4375], blend(OAK, 0x7d5a3a, a.random() * 0.7));
  for (const x of SIDES) {
    a.box([0.05, 0.36, 0.05], [x * 0.68, 0, 0.392], 0x7d5a3a, 0.006);
    for (const y of SIDES) a.tube([[x * 0.68, y * 0.13, 0.39], [x * 0.74, y * 0.19, 0]], 0.024, 0x7d5a3a, 8, { foot: 0x5a3f28 });
    a.tube([[x * 0.7, -0.16, 0.18], [x * 0.7, 0.16, 0.18]], 0.014, 0x7d5a3a, 7);
  }
  a.box([0.42, 0.3, 0.02], [-0.55, 0, 0.47], 0xa8352b, 0.008, { turn: [0, 0, 0.05] });
  for (let i = 0; i < 6; i += 1) a.box([0.02, 0.302, 0.004], [-0.715 + i * 0.066, 0, 0.481], i % 2 ? 0xe9c86b : 0x2f5552, 0, { turn: [0, 0, 0.05] });
  return a;
};

const coffeePlant = (): Carver => {
  const a = new Carver(1851, 0);
  a.lathe([[0.16, 0], [0.2, 0.04], [0.215, 0.24], [0.2, 0.32], [0.215, 0.34], [0.2, 0.345], [0.185, 0.3], [0, 0.3]], [0, 0, 0], 0xb0603c, 26, { smooth: 60, isOpen: true });
  a.ring(0.214, 0.011, [0, 0, 0.335], 0xc27348, 26, 7);
  scattered(a, 20, 0.17, (x, y) => a.ball(0.02, [x, y, 0.3], 0x4a3324, 1, { rough: 0.2 }));
  a.tube([[0, 0, 0.28], [0.02, 0.01, 0.7], [-0.01, 0, 1.1], [0.01, 0.01, 1.42]], 0.016, 0x7a5a3e, 8);
  for (let tier = 0; tier < 6; tier += 1) for (let i = 0; i < 4; i += 1) {
    const [turn, up, long] = [i * UP + tier * 0.8, 0.55 + tier * 0.155, 0.38 - tier * 0.04];
    const at = (share: number): Vec => [Math.cos(turn) * long * share, Math.sin(turn) * long * share, up + 0.1 * share - 0.16 * share * share];
    a.tube([at(0), at(0.5), at(1)], 0.006, 0x6b7a42, 5);
    for (const share of [0.4, 0.7, 1]) {
      for (const side of SIDES) a.leaf(0.17 - tier * 0.008, 0.075, at(share), [0.18, 0, turn - UP + side * (share === 1 ? 0.35 : 1)], LEAVES[1], LEAVES[2], 0.15);
      if (share < 1) for (let k = 0; k < 3; k += 1) a.ball(0.0125, [at(share)[0] + Math.cos(k * 2.1) * 0.016, at(share)[1] + Math.sin(k * 2.1) * 0.016, at(share)[2] - 0.012], (tier + i + k) % 4 ? 0xb8242a : 0xd98a2c, 2, GLOSSY);
    }
  }
  return a;
};

const platformScale = (): Carver => {
  const a = new Carver(1852, 0.25);
  a.box([0.56, 0.7, 0.08], [0, -0.05, 0.07], 0x2f5552, 0.014, GLOSSY);
  a.box([0.5, 0.56, 0.018], [0, -0.1, 0.118], STEEL, 0.004, SHINY);
  for (let i = 0; i < 24; i += 1) a.box([0.05, 0.008, 0.004], [-0.18 + (i % 4) * 0.12, -0.32 + Math.floor(i / 4) * 0.088, 0.128], 0x7c8388, 0, { turn: [0, 0, i % 2 ? 0.6 : -0.6] });
  for (const x of SIDES) a.cylinder(0.035, 0.03, [x * 0.24 - 0.015, 0.25, 0.035], IRON, 0.006, 14, { turn: [0, UP, 0] });
  a.box([0.11, 0.07, 1.05], [0, 0.27, 0.6], 0x2f5552, 0.014, GLOSSY);
  a.box([0.56, 0.05, 0.05], [0, 0.25, 1.13], BRASS, 0.008, SHINY);
  for (let i = 0; i < 21; i += 1) a.box([0.003, 0.004, i % 5 ? 0.014 : 0.026], [-0.25 + i * 0.025, 0.2245, 1.14], IRON);
  a.lathe([[0.026, -0.02], [0.03, -0.01], [0.03, 0.03], [0.02, 0.04], [0, 0.04]], [0.09, 0.25, 1.13], IRON, 14, GLOSSY);
  a.tube([[0.26, 0.25, 1.12], [0.26, 0.25, 0.98]], 0.004, IRON, 5);
  for (let i = 0; i < 3; i += 1) a.lathe([[0.036, 0], [0.038, 0.004], [0.038, 0.016], [0.034, 0.02], [0, 0.02]], [0.26, 0.25, 0.93 + i * 0.021], IRON, 16, GLOSSY);
  return a;
};

export const STORE = {
  sack_brasil: lyingSack(0), sack_kenya: lyingSack(1), sack_java: lyingSack(2), open_sack: openSack, pallet, coffee_mill: mill, packing_bench: packingBench, twine, farm_bench: farmBench,
  coffee_plant: coffeePlant, platform_scale: platformScale,
} as const;
