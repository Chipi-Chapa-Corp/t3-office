import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, OAK } from "../../world/shopJoinery.ts";
import { GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { GLAZE } from "./counter.ts";
import { BENCH } from "./sizes.ts";

const TAU = Math.PI * 2;
const TIN = 0xd5dadb;
const CEDAR = [0xb98452, 0xc4915d, 0xad7847] as const;
const PAPER = 0xf6ead0;
const INK = 0x2a2220;
const RED = 0xb5382a;

const bench = (): Carver => {
  const a = new Carver(1351, 0.4);
  const { depth, top, width } = BENCH;
  const [front, door, steel] = [-depth / 2 + 0.06, width / 3 - 0.01, 0xa3b0b4];
  const shiny = { code: LACQUER_CODE };
  const chrome = { code: CHROME_CODE };
  const handle = (x: number, z: number, long: number) => {
    a.tube([[x - long / 2, front - 0.046, z], [x + long / 2, front - 0.046, z]], 0.0075, 0xeef1f1, 8, chrome);
    for (const side of [-0.4, 0.4]) a.cylinder(0.005, 0.036, [x + side * long, front - 0.01, z], 0xeef1f1, 0, 7, { ...chrome, turn: [Math.PI / 2, 0, 0] });
  };
  a.box([width, depth - 0.07, top - 0.14], [0, 0.035, 0.1 + (top - 0.14) / 2], 0x6f777c);
  a.box([width - 0.04, 0.02, 0.09], [0, front + 0.05, 0.05], 0x26262a);
  for (const x of [-0.7, -0.25, 0.25, 0.7]) {
    a.cylinder(0.017, 0.1, [x, front + 0.02, 0.008], 0xc3cacc, 0, 10, chrome);
    a.cylinder(0.026, 0.01, [x, front + 0.02, 0], 0x26262a, 0.003, 12);
  }
  a.box([width, depth, 0.036], [0, 0, top - 0.018], TIN, 0.011, shiny);
  a.box([width, 0.02, 0.03], [0, -depth / 2 + 0.018, top - 0.045], TIN, 0.006, shiny);
  for (const side of [-1, 1]) {
    const x = (side * width) / 3;
    a.box([door, 0.02, top - 0.19], [x, front, 0.115 + (top - 0.19) / 2], steel, 0.006, shiny);
    a.box([door - 0.09, 0.012, top - 0.34], [x, front - 0.007, 0.105 + (top - 0.19) / 2], blend(steel, 0xffffff, 0.12), 0.005, shiny);
    handle(x, top - 0.125, 0.2);
    for (const z of [0.2, top - 0.2]) a.cylinder(0.007, 0.05, [x + side * (door / 2 - 0.004), front - 0.011, z - 0.025], 0xc3cacc, 0, 8, chrome);
  }
  for (const [z, tall] of [[0.735, 0.21], [0.5075, 0.235], [0.25, 0.27]] as const) {
    a.box([door, 0.02, tall], [0, front, z], steel, 0.006, shiny);
    handle(0, z + tall / 2 - 0.05, 0.26);
  }
  const hang = [[-0.0315, -0.16], [-0.0375, -0.05], [-0.037, 0.003], [-0.046, 0.0115], [-0.0555, 0.003], [-0.0585, -0.06], [-0.0615, -0.15], [-0.06, -0.24]] as const;
  a.sheet(hang.map(([y, z], row) => Array.from({ length: 7 }, (_, k): Vec => [width / 3 - 0.05 + k * 0.0155, front + y - (row > 5 ? 0.004 * (k % 2) : 0), top - 0.125 + z])), null, (_, column) => ({ color: column === 1 || column === 4 ? RED : PAPER }), 80);
  return a;
};

const splash = (): Carver => {
  const a = new Carver(1352, 0.2);
  const [columns, rows, height] = [10, 4, 0.5];
  a.box([BENCH.width, 0.012, height], [0, 0.006, height / 2], 0x16293d);
  for (let i = 0; i < columns * rows; i += 1) {
    const [column, row] = [i % columns, Math.floor(i / columns)];
    a.quad(BENCH.width / columns - 0.008, height / rows - 0.008, [((column + 0.5) / columns - 0.5) * BENCH.width, -0.002, ((row + 0.5) / rows) * height], blend(any(a, GLAZE), 0x4f93a8, a.random() ** 4), { code: LACQUER_CODE, turn: [(a.random() - 0.5) * 0.05, 0, (a.random() - 0.5) * 0.05] });
  }
  return a;
};

const bowlShelf = (): Carver => {
  const a = new Carver(1353, 0.35);
  for (const [z, depth] of [[0, 0.3], [0.42, 0.26]] as const) {
    a.box([1.8, depth, 0.035], [0, 0.15 - depth / 2, z], CEDAR[1], 0.008, GLOSSY);
    for (const x of [-0.78, 0.78]) a.box([0.03, depth - 0.04, 0.12], [x, 0.14 - depth / 2, z - 0.07], CEDAR[2], 0.006);
  }
  return a;
};

const menuRail = (): Carver => {
  const a = new Carver(1354, 0);
  a.box([1.9, 0.03, 0.045], [0, 0, 0], 0x3a2a22, 0.006);
  return a;
};

const tablet = (seed: number, picture: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, 0);
  a.box([0.125, 0.016, 0.48], [0, 0, -0.26], 0xffffff, 0.004, { smooth: 80, paint: true });
  a.at([0, -0.0095, -0.13], [Math.PI / 2, 0, 0], () => picture(a));
  for (const top of [-0.245, -0.325, -0.405]) {
    const lean = (a.random() - 0.5) * 0.5;
    for (let i = 0; i < 2; i += 1) a.quad(0.034 + a.random() * 0.032, 0.01, [(a.random() - 0.5) * 0.012, -0.0095, top - i * 0.03], INK);
    a.quad(0.01, 0.03 + a.random() * 0.028, [(a.random() - 0.5) * 0.034, -0.0098, top - 0.018], INK, { turn: [0, lean, 0] });
  }
  return a;
};

const noodleTable = (): Carver => {
  const a = new Carver(1355, 0.4);
  const [w, d, top] = [1.7, 0.6, 0.86];
  a.box([w, d, 0.06], [0, 0, top - 0.03], CEDAR[1], 0.012, GLOSSY);
  for (const x of [-0.76, 0.76]) for (const y of [-0.22, 0.22]) a.box([0.07, 0.07, top - 0.06], [x, y, (top - 0.06) / 2], CEDAR[2], 0);
  a.box([w - 0.1, 0.04, 0.09], [0, -0.23, top - 0.12], CEDAR[2], 0.008);
  a.box([w - 0.12, d - 0.1, 0.03], [0, 0, 0.24], CEDAR[2], 0.006);
  scattered(a, 18, 0.2, (x, y) => a.lathe([[0.007 + a.random() * 0.01, 0], [0, 0.003]], [-0.1 + x, -0.06 + y * 0.7, top], 0xfbf5e6, 6, { isOpen: true }));
  return a;
};

const nookCurtain = (): Carver => {
  const a = new Carver(1356, 0);
  a.tube([[-0.86, 0, 0], [0.86, 0, 0]], 0.017, CEDAR[2], 8);
  const cloth = 0x1f3355;
  along(4, 1.66, (x, i) => {
    const w = 0.4;
    const rows = Array.from({ length: 4 }, (_, row) => Array.from({ length: 6 }, (__, k): Vec => {
      const [u, v] = [k / 5 - 0.5, row / 3];
      return [x + u * w, -0.012 - 0.022 * Math.sin(u * 9 + i * 1.7) * v, 0.012 - v * 0.62];
    }));
    a.sheet(rows, [0, 5, 0], () => ({ color: cloth }), 80);
    a.ring(0.105, 0.012, [x, -0.036, -0.3], PAPER, 20, 4, [Math.PI / 2, 0, 0]);
    if (i === 2) for (const z of [-0.27, -0.3, -0.33]) a.tube([[x - 0.06, -0.037, z], [x - 0.02, -0.037, z + 0.012], [x + 0.02, -0.037, z - 0.012], [x + 0.06, -0.037, z]], 0.006, PAPER, 4);
    if (i === 3) a.lathe([[0.036, 0], [0.036, 0.004], [0, 0.005]], [x, -0.034, -0.318], PAPER, 14, { turn: [Math.PI / 2, 0, 0], isOpen: true });
    if (i === 3) a.plate([[-0.029, 0], [0.029, 0], [0, 0.066]], 0.005, [x, -0.034, -0.298], PAPER, 0, { turn: [Math.PI / 2, 0, 0] });
    if (i === 1) a.box([0.1, 0.006, 0.11], [x, -0.036, -0.3], PAPER, 0.002);
    if (i === 0) a.ball(0.04, [x, -0.036, -0.3], PAPER, 2, { stretch: [1, 0.15, 1] });
  });
  return a;
};

const luckyCat = (): Carver => {
  const a = new Carver(1357, 0.1);
  const white = 0xfaf3e6;
  a.lathe([[0.07, 0], [0.085, 0.01], [0.09, 0.06], [0.066, 0.13], [0.05, 0.15]], [0, 0, 0], white, 20, { ...GLOSSY, isOpen: true });
  a.ball(0.075, [0, -0.005, 0.2], white, 2, { ...GLOSSY, stretch: [1.12, 0.95, 0.9] });
  for (const s of [-1, 1]) {
    a.lathe([[0.026, 0], [0.014, 0.026], [0, 0.044]], [s * 0.047, 0, 0.248], white, 10, { ...GLOSSY, turn: [0, s * 0.3, 0] });
    a.lathe([[0.015, 0], [0, 0.028]], [s * 0.047, -0.013, 0.252], RED, 8, { turn: [0, s * 0.3, 0] });
    a.tube([[s * 0.042, -0.071, 0.212], [s * 0.028, -0.077, 0.22], [s * 0.014, -0.075, 0.212]], 0.003, INK, 5);
  }
  a.ball(0.007, [0, -0.078, 0.194], 0xe58a8a, 1);
  a.ring(0.06, 0.008, [0, 0, 0.146], RED, 18, 6);
  a.ball(0.014, [0, -0.066, 0.138], BRASS, 2, { code: CHROME_CODE });
  a.ball(0.03, [-0.045, -0.066, 0.08], white, 2, { ...GLOSSY, stretch: [1, 1.2, 0.8] });
  a.lathe([[0.03, 0], [0.032, 0.005], [0.03, 0.01], [0, 0.01]], [-0.02, -0.084, 0.05], 0xe0b040, 14, { code: CHROME_CODE, turn: [Math.PI / 2, 0, 0], stretch: [0.8, 1.2, 1] });
  return a;
};

const catPaw = (): Carver => {
  const a = new Carver(1360, 0.06);
  const white = 0xfaf3e6;
  a.tube([[0, 0, 0], [0.026, -0.016, 0.07], [0.022, -0.03, 0.138]], 0.021, white, 9, GLOSSY);
  a.ball(0.026, [0.022, -0.035, 0.148], white, 2, GLOSSY);
  for (const x of [-0.01, 0.004, 0.018]) a.ball(0.006, [0.018 + x, -0.06, 0.15], 0xe9a0a0, 1, GLOSSY);
  return a;
};

const crate = (): Carver => {
  const a = new Carver(1358, 0.3);
  for (const z of [0.04, 0.13, 0.22]) {
    for (const y of [-0.17, 0.17]) a.box([0.52, 0.014, 0.07], [0, y, z], any(a, CEDAR), 0.004);
    for (const x of [-0.26, 0.26]) a.box([0.014, 0.34, 0.07], [x, 0, z], any(a, CEDAR), 0.004);
  }
  a.box([0.5, 0.33, 0.02], [0, 0, 0.012], CEDAR[2]);
  return a;
};

const waterStation = (): Carver => {
  const a = new Carver(1359, 0.25);
  a.box([0.5, 0.36, 0.05], [0, 0, 0.8], OAK, 0.012, GLOSSY);
  a.box([0.44, 0.3, 0.74], [0, 0, 0.4], 0x37302e);
  for (const x of [-0.12, 0.12]) a.box([0.2, 0.012, 0.6], [x, -0.155, 0.42], 0x423734, 0.004);
  return a;
};

export const LARDER = {
  bench,
  splash,
  bowl_shelf: bowlShelf,
  menu_rail: menuRail,
  tablet_bowl: tablet(1381, (a) => {
    a.lathe([[0.02, 0], [0.032, 0.003]], [0, -0.012, 0], RED, 12, { isOpen: true, stretch: [1.4, 0.8, 1] });
    for (const x of [-0.02, 0, 0.02]) a.tube([[x, 0.018, 0.002], [x + 0.008, 0.032, 0.002], [x, 0.046, 0.002]], 0.004, INK, 4);
  }),
  tablet_egg: tablet(1382, (a) => {
    a.lathe([[0.034, 0], [0, 0.002]], [0, 0, 0], 0xffffff, 14, { isOpen: true, stretch: [1, 1.25, 1] });
    a.lathe([[0.017, 0], [0, 0.003]], [0, -0.006, 0.002], 0xf0861c, 12, { isOpen: true });
  }),
  tablet_swirl: tablet(1383, (a) => a.tube(Array.from({ length: 16 }, (_, i): Vec => [Math.cos(i * 0.75) * (0.006 + i * 0.0021), Math.sin(i * 0.75) * (0.006 + i * 0.0021), 0.002]), 0.004, 0xe9607f, 4)),
  noodle_table: noodleTable,
  nook_curtain: nookCurtain,
  lucky_cat: luckyCat,
  cat_paw: catPaw,
  crate,
  water_station: waterStation,
} as const;
