import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON, LEAVES, LIT, OAK } from "../../world/shopJoinery.ts";
import { GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { MARBLE } from "./sizes.ts";
import { basil, mozzarella, mushroom, olive, salami } from "./slices.ts";

const TAU = Math.PI * 2;
const STONE = 0x4f7466;
const VEINS = [0x9dbcab, 0x7fa392, 0xc3d6c6] as const;
const GLAZES = [0xb94a2e, 0xa53f28, 0xc65f38] as const;
const FERN = 0x2f5a4c;
const MILK = 0xf6ead2;
const DEEP = 4;

export const marble = (): Carver => {
  const a = new Carver(1641, 0.45);
  const { radius, top } = MARBLE;
  const drum = radius - 0.16;
  const [sides, rows] = [44, 7];
  a.lathe([[drum - 0.06, 0], [drum - 0.06, 0.1], [drum, 0.1], [drum, top - 0.05]], [0, 0, 0], 0x5f2a1f, sides, { isOpen: true, smooth: 40 });
  const height = (top - 0.2) / rows;
  for (let line = 0; line < rows; line += 1) for (let i = 0; i < sides; i += 1) {
    const turn = ((i + (line % 2) / 2) / sides) * TAU;
    const color = line === rows - 2 ? (i % 2 ? MILK : FERN) : line === 0 ? FERN : blend(any(a, GLAZES), 0xf0935a, a.random() ** 3 * 0.6);
    a.quad((drum * TAU) / sides - 0.007, height - 0.007, [Math.sin(turn) * (drum + 0.006), -Math.cos(turn) * (drum + 0.006), 0.125 + (line + 0.5) * height], color, { code: LACQUER_CODE, turn: [(a.random() - 0.5) * 0.07, 0, turn + (a.random() - 0.5) * 0.08] });
  }
  a.lathe([[drum, top - 0.055], [radius - 0.02, top - 0.055], [radius, top - 0.04], [radius, top - 0.014], [radius - 0.014, top], [0, top]], [0, 0, 0], STONE, 56, { ...GLOSSY, isOpen: true });
  for (let i = 0; i < 15; i += 1) {
    const [from, away, bend] = [a.random() * TAU, 0.15 + a.random() * 0.6, (a.random() - 0.5) * 1.6];
    const reach = Math.sqrt((radius - 0.03) ** 2 - away * away) * 0.75;
    a.tube(Array.from({ length: 7 }, (_, k): Vec => {
      const along = (k / 6 - 0.5) * 2 * reach * (0.4 + a.random() * 0.1);
      const out = away + 0.05 * Math.sin(k * bend + i) + (a.random() - 0.5) * 0.035;
      return [Math.cos(from) * out - Math.sin(from) * along, Math.sin(from) * out + Math.cos(from) * along, top - 0.0012];
    }), 0.0026, any(a, VEINS), 3, GLOSSY);
  }
  scattered(a, 90, radius * 0.92, (x, y) => {
    if (Math.hypot(x, y) < 0.44) return;
    a.lathe([[0.003 + a.random() ** 3 * 0.016, 0], [0, 0.0016]], [x + (a.random() - 0.5) * 0.08, y + (a.random() - 0.5) * 0.08, top], 0xf0ead8, 5, { isOpen: true });
  });
  a.ring(drum + 0.07, 0.018, [0, 0, 0.2], BRASS, 44, 6);
  for (let i = 0; i < 10; i += 1) a.box([0.016, 0.08, 0.016], [Math.sin((i / 10) * TAU) * (drum + 0.035), -Math.cos((i / 10) * TAU) * (drum + 0.035), 0.2], BRASS, 0, { turn: [0, 0, (i / 10) * TAU] });
  return a;
};

export const turntable = (): Carver => {
  const a = new Carver(1642, 0.2);
  a.cylinder(0.13, 0.03, [0, 0, 0], IRON, 0, 16);
  a.cylinder(0.415, 0.026, [0, 0, 0.03], OAK, 0.007, 36, GLOSSY);
  for (const r of [0.14, 0.27, 0.4]) a.ring(r, 0.0022, [0, 0, 0.0555], 0x8a5a34, 36, 3);
  return a;
};

const tub = (seed: number, fill: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, 0.35);
  a.lathe([[0.24, 0], [0.26, 0.02], [0.4, 0.16], [0.44, 0.3], [0.455, 0.315], [0.44, 0.325], [0.425, 0.31]], [0, 0, 0], MILK, 26, { ...GLOSSY, isOpen: true });
  a.lathe([[0.425, DEEP + 0.31], [0.38, DEEP + 0.17], [0, DEEP + 0.15]], [0, 0, -DEEP], 0xe6d6b6, 26, { ...GLOSSY, isOpen: true });
  a.lathe([[0.412, 0.19], [0.429, 0.222]], [0, 0, 0.0], FERN, 26, { ...GLOSSY, isOpen: true });
  fill(a);
  return a;
};
const heaped = (a: Carver, count: number, place: (at: Vec, lean: Vec) => void): void =>
  scattered(a, count, 0.3, (x, y) => place([x, y, 0.36 - Math.hypot(x, y) * 0.35 + a.random() * 0.04], [(a.random() - 0.5) * 0.9, (a.random() - 0.5) * 0.9, a.random() * TAU]));

export const TUBS = {
  tub_sauce: tub(1651, (a) => {
    a.lathe([[0.42, 0.27], [0.3, 0.283], [0.16, 0.276], [0, 0.29]], [0, 0, 0], 0xc8391b, 26, { ...GLOSSY, isOpen: true });
    for (let i = 0; i < 9; i += 1) a.ball(0.025, [Math.cos(i * 2.4) * 0.1 * Math.sqrt(i), Math.sin(i * 2.4) * 0.1 * Math.sqrt(i), 0.28], 0xe0562a, 1, { ...GLOSSY, stretch: [1.3, 1, 0.5] });
    a.lathe([[0.075, 0], [0.09, 0.03], [0.07, 0.055], [0, 0.06]], [0.1, 0.05, 0.27], 0xc3c9cc, 14, { code: CHROME_CODE, isOpen: true });
    a.tube([[0.12, 0.07, 0.3], [0.26, 0.17, 0.5], [0.46, 0.32, 0.78]], 0.018, 0xc3c9cc, 6, { code: CHROME_CODE });
  }),
  tub_cheese: tub(1652, (a) => heaped(a, 13, (at) => mozzarella(a, at, 0.085 + a.random() * 0.02))),
  tub_salami: tub(1653, (a) => heaped(a, 15, (at, lean) => salami(a, at, lean, 0.11))),
  tub_mushrooms: tub(1654, (a) => heaped(a, 17, (at, lean) => mushroom(a, at, lean, 0.1))),
  tub_olives: tub(1655, (a) => heaped(a, 34, (at, lean) => olive(a, at, lean))),
} as const;

export const basilPot = (): Carver => {
  const a = new Carver(1656, 0.4);
  a.lathe([[0.27, 0], [0.35, 0.34], [0.4, 0.34], [0.41, 0.46], [0.36, 0.46], [0.34, 0.4], [0, 0.4]], [0, 0, 0], 0xc8683f, 20, { isOpen: true, smooth: 40 });
  a.lathe([[0.345, 0.41], [0, 0.43]], [0, 0, 0], 0x4a3226, 14, { isOpen: true });
  for (let i = 0; i < 46; i += 1) {
    const [turn, up] = [i * 2.4, i / 45];
    const away = 0.4 * Math.sqrt(1 - up * 0.92);
    basil(a, [Math.sin(-turn) * away * 0.55, Math.cos(turn) * away * 0.55, 0.52 + up * 0.36], [0.35 + up * 0.5, 0, turn], 0.26 + (1 - up) * 0.07);
  }
  for (let i = 0; i < 6; i += 1) a.tube([[Math.cos(i) * 0.08, Math.sin(i) * 0.08, 0.4], [Math.cos(i) * 0.16, Math.sin(i) * 0.16, 0.8]], 0.012, any(a, LEAVES), 4);
  return a;
};

export const oilCan = (): Carver => {
  const a = new Carver(1657, 0.15);
  a.lathe([[0.05, 0], [0.056, 0.006], [0.056, 0.12], [0.016, 0.175], [0.012, 0.19]], [0, 0, 0], 0xd99a3c, 18, { code: CHROME_CODE, smooth: 40, isOpen: true });
  a.tube([[0, 0.02, 0.165], [0, 0.07, 0.19], [0, 0.13, 0.25]], 0.0055, 0xd99a3c, 6, { code: CHROME_CODE });
  a.tube([[0, -0.05, 0.05], [0, -0.095, 0.08], [0, -0.09, 0.14], [0, -0.03, 0.155]], 0.006, 0xb37a2c, 6, { code: CHROME_CODE });
  return a;
};

export const floorMat = (): Carver => {
  const a = new Carver(1658, 0.1);
  a.box([0.68, 0.46, 0.012], [0, 0, 0.006], 0x2a2a2e, 0.005);
  for (let i = 0; i < 24; i += 1) a.quad(0.092, 0.092, [-0.275 + (i % 6) * 0.11, -0.165 + Math.floor(i / 6) * 0.11, 0.0128], (i + Math.floor(i / 6)) % 2 ? 0xf0e3cc : 0xb5382a, { turn: [-Math.PI / 2, 0, 0] });
  return a;
};

export const lamp = (): Carver => {
  const a = new Carver(1659, 0);
  a.tube([[0, 0, 0], [0, 0, -0.5]], 0.006, IRON, 4);
  a.lathe([[0.03, -0.47], [0.05, -0.52], [0.21, -0.66], [0.215, -0.675]], [0, 0, 0], 0xb5382a, 24, { ...GLOSSY, isOpen: true });
  a.lathe([[0.213, -0.675], [0.2, -0.66], [0.04, -0.53]], [0, 0, 0], MILK, 24, { ...GLOSSY, isOpen: true });
  a.ball(0.045, [0, 0, -0.63], 0xffe2a8, 2, LIT);
  return a;
};
