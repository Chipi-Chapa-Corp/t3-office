import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, IRON, LEAVES, OAK } from "../../world/shopJoinery.ts";
import { bambooShoot, cornKernel, fishCake, GLOSSY, halfEgg, noodleNest, porkSlice, scallionRing, scattered, seaweedSheet } from "../kitchen/ingredients.ts";
import { BENCH } from "./sizes.ts";

const TAU = Math.PI * 2;
const TIN = 0xd5dadb;
const CEDAR = [0xb98452, 0xc4915d, 0xad7847] as const;
const DARK = 0x3a2a22;
const PAPER = 0xf6ead0;
const INK = 0x2a2220;
const RED = 0xb5382a;
const POTS = [0x23365c, RED, 0x26262a, 0xe9dcc0, 0x3f6f62] as const;

function tray(a: Carver): void {
  const [w, d, h] = [0.86, 0.72, 0.36];
  a.box([w, d, 0.04], [0, 0, 0.02], TIN, 0.01, { code: LACQUER_CODE });
  for (const s of [-1, 1]) {
    a.box([0.034, d, h], [(s * (w - 0.034)) / 2, 0, h / 2], TIN, 0.012, { code: LACQUER_CODE });
    a.box([w, 0.034, h], [0, (s * (d - 0.034)) / 2, h / 2], TIN, 0.012, { code: LACQUER_CODE });
  }
  a.box([w - 0.05, d - 0.05, 0.14], [0, 0, 0.1], 0xaeb5b8);
}

const heaped = (seed: number, fill: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, 0.4);
  tray(a);
  fill(a);
  return a;
};

const mound = (x: number, y: number, top: number) => 0.2 + (top - 0.2) * Math.max(0, 1 - (x / 0.42) ** 2) * Math.max(0, 1 - (y / 0.35) ** 2);

export const TRAYS = {
  tray_scallions: heaped(1341, (a) => scattered(a, 190, 0.5, (x, y) => scallionRing(a, [x * 0.76, y * 0.6, mound(x * 0.76, y * 0.6, 0.44) + a.random() * 0.02]))),
  tray_eggs: heaped(1342, (a) => {
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 3; i += 1) halfEgg(a, [(i - 1) * 0.262, (row - 1) * 0.21, 0.3 + (row === 1 ? 0.012 : 0)], [(a.random() - 0.5) * 0.3, (a.random() - 0.5) * 0.3, (a.random() - 0.5) * 0.5]);
  }),
  tray_pork: heaped(1343, (a) => {
    for (let i = 0; i < 8; i += 1) porkSlice(a, [-0.2 + (i % 4) * 0.13, i < 4 ? 0.14 : -0.14, 0.24 + (i % 4) * 0.022], [0.1, -0.24, i * 1.3], 0.17);
  }),
  tray_naruto: heaped(1344, (a) => {
    for (let i = 0; i < 14; i += 1) fishCake(a, [-0.3 + (i % 5) * 0.15, -0.21 + Math.floor(i / 5) * 0.2, 0.25 + (i % 3) * 0.018], [0.32 - (i % 2) * 0.2, (a.random() - 0.5) * 0.4, i], 0.115);
  }),
  tray_corn: heaped(1345, (a) => scattered(a, 170, 0.5, (x, y) => cornKernel(a, [x * 0.78, y * 0.62, mound(x * 0.78, y * 0.62, 0.43) + a.random() * 0.016]))),
  tray_bamboo: heaped(1346, (a) => {
    for (let i = 0; i < 40; i += 1) bambooShoot(a, [(a.random() - 0.5) * 0.4, (a.random() - 0.5) * 0.5, 0.2 + i * 0.0045], [0, (a.random() - 0.5) * 0.2, (a.random() - 0.5) * 0.9], 0.3);
  }),
  tray_seaweed: heaped(1347, (a) => {
    for (let i = 0; i < 9; i += 1) seaweedSheet(a, [(i % 2) * 0.03 - 0.01, 0.24 - i * 0.06, 0.12], [-0.12 - a.random() * 0.12, 0, (a.random() - 0.5) * 0.14], [0.64, 0.42]);
  }),
} as const;
function bench(a: Carver, w: number): void {
  const { depth, top } = BENCH;
  a.box([w, depth - 0.06, top - 0.14], [0, 0.03, 0.1 + (top - 0.14) / 2], 0xaab1b5);
  a.box([w, depth - 0.12, 0.1], [0, 0.04, 0.05], 0x26262a);
  a.box([w, depth, 0.045], [0, 0, top - 0.0225], TIN, 0.012, { code: LACQUER_CODE });
  const doors = Math.round(w / 0.48);
  along(doors, w, (x) => {
    a.box([w / doors - 0.02, 0.016, top - 0.2], [x, -depth / 2 + 0.052, 0.12 + (top - 0.2) / 2], 0xbcc3c6, 0.006, { code: LACQUER_CODE });
    a.box([0.16, 0.02, 0.016], [x, -depth / 2 + 0.036, top - 0.15], 0xeef1f1, 0.004, { code: CHROME_CODE });
  });
}

const cuttingBench = (): Carver => {
  const a = new Carver(1351, 0.4);
  const { top } = BENCH;
  bench(a, 1.5);
  a.box([0.66, 0.4, 0.05], [-0.18, -0.03, top + 0.025], CEDAR[1], 0.01, GLOSSY);
  for (const y of [-0.12, 0.02]) a.box([0.65, 0.003, 0.002], [-0.18, y, top + 0.0505], CEDAR[2]);
  a.at([-0.36, 0.02, top + 0.05], [0, 0, 0], () => {
    a.at([0, 0, 0.068], [0, Math.PI / 2, 0], () => a.lathe([[0.045, -0.1], [0.066, -0.09], [0.072, -0.02], [0.07, 0.06], [0.064, 0.1], [0, 0.1]], [0, 0, 0], 0x8a4224, 18, { ...GLOSSY, isOpen: true }));
    for (let i = 0; i < 6; i += 1) a.ring(0.0705, 0.003, [-0.085 + i * 0.034, 0, 0.068], 0xe7d3a6, 16, 4, [0, Math.PI / 2, 0]);
  });
  for (let i = 0; i < 4; i += 1) a.at([-0.21 + i * 0.047, 0.01, top + 0.1 - i * 0.004], [0, 0.62, 0], () => a.at([0, 0, 0], [0, 0, 0], () => {
    a.lathe([[0.062, 0], [0.062, 0.007], [0, 0.007]], [0, 0, 0], 0x7d3b20, 18, { ...GLOSSY, isOpen: true });
    a.lathe([[0.056, 0.007], [0.054, 0.0085], [0, 0.0085]], [0, 0, 0], 0xc98a63, 18, { ...GLOSSY, isOpen: true });
    a.ring(0.04, 0.003, [0, 0, 0.008], 0xf3dab6, 14, 4, [0, 0, i], 4.6);
    a.ring(0.02, 0.0026, [0, 0, 0.008], 0xf3dab6, 10, 4, [0, 0, i + 2], 4.2);
  }));
  a.box([0.26, 0.052, 0.003], [0.06, -0.14, top + 0.053], 0xeef2f3, 0, { code: CHROME_CODE, turn: [0, 0, 0.16] });
  a.box([0.12, 0.028, 0.022], [0.245, -0.11, top + 0.06], DARK, 0.007, { ...GLOSSY, turn: [0, 0, 0.16] });
  for (let i = 0; i < 9; i += 1) {
    const [y, z] = [0.09 + (i % 3) * 0.022, top + 0.062 + Math.floor(i / 3) * 0.018];
    a.tube([[0.26, y, z], [0.34, y + 0.004, z]], 0.0095, 0xf6f6e4, 7, GLOSSY);
    a.tube([[0.34, y + 0.004, z], [0.46, y + 0.012, z + 0.004], [0.62, y + (i % 3) * 0.02, z + 0.012]], 0.0085, any(a, LEAVES), 6);
  }
  a.tube([[0.4, 0.075, top + 0.05], [0.4, 0.075, top + 0.115], [0.4, 0.155, top + 0.115], [0.4, 0.155, top + 0.05]], 0.0045, RED, 5);
  return a;
};

const stoveBench = (): Carver => {
  const a = new Carver(1352, 0.4);
  const { top } = BENCH;
  bench(a, 1.5);
  a.lathe([[0.17, 0], [0.19, 0.02], [0.2, 0.2], [0.19, 0.24]], [-0.44, 0, top], 0xe9dcc0, 26, { ...GLOSSY, isOpen: true });
  a.lathe([[0.2, 0], [0.205, 0.02], [0.12, 0.05], [0.04, 0.055], [0.04, 0.085], [0, 0.09]], [-0.44, 0, top + 0.235], 0x8a5a34, 26, { ...GLOSSY, isOpen: true });
  a.ring(0.2, 0.006, [-0.44, 0, top + 0.1], 0x23365c, 26, 5);
  for (const [i, color] of [0x5c2a18, 0x26262a, 0xe0c48a].entries()) {
    const x = -0.08 + i * 0.17;
    a.lathe([[0.055, 0], [0.07, 0.02], [0.073, 0.13], [0.05, 0.17], [0.05, 0.19]], [x, 0.06, top], color, 16, { ...GLOSSY, isOpen: true });
    a.lathe([[0.055, 0], [0.056, 0.012], [0.014, 0.02], [0.014, 0.036], [0, 0.038]], [x, 0.06, top + 0.19], CEDAR[0], 14, { ...GLOSSY, isOpen: true });
    a.box([0.05, 0.002, 0.08], [x, -0.012, top + 0.08], PAPER);
    for (let k = 0; k < 2; k += 1) a.box([0.026, 0.002, 0.012], [x, -0.0135, top + 0.095 - k * 0.026], INK);
  }
  a.box([0.34, 0.26, 0.09], [0.5, 0.02, top + 0.045], CEDAR[0], 0.008);
  for (let i = 0; i < 9; i += 1) a.ball(0.038, [0.385 + (i % 3) * 0.113, -0.06 + Math.floor(i / 3) * 0.082, top + 0.085], blend(0xe9c7a0, 0xfaeedd, a.random()), 2, { stretch: [1.2, 0.95, 0.95], turn: [0, 0, a.random() * 3] });
  return a;
};

const bowlShelf = (): Carver => {
  const a = new Carver(1353, 0.35);
  for (const [z, depth] of [[0, 0.3], [0.42, 0.26]] as const) {
    a.box([1.8, depth, 0.035], [0, 0.15 - depth / 2, z], CEDAR[1], 0.008, GLOSSY);
    for (const x of [-0.78, 0.78]) a.box([0.03, depth - 0.04, 0.12], [x, 0.14 - depth / 2, z - 0.07], CEDAR[2], 0.006);
  }
  along(6, 1.7, (x, i) => {
    const tall = 3 + ((i * 2) % 3);
    for (let k = 0; k < tall; k += 1) a.lathe([[0.045, 0], [0.047, 0.008], [0.09, 0.03], [0.116, 0.072], [0.112, 0.074], [0.085, 0.034]], [x + (a.random() - 0.5) * 0.006, 0.02, 0.018 + k * 0.034], POTS[(i * 3) % POTS.length]!, 20, { ...GLOSSY, isOpen: true });
  });
  along(9, 1.7, (x, i) => {
    if (i % 3 === 2) return a.lathe([[0.035, 0], [0.05, 0.02], [0.052, 0.09], [0.022, 0.15], [0.02, 0.2], [0.028, 0.21]], [x, 0.03, 0.438], POTS[i % POTS.length]!, 14, { ...GLOSSY, isOpen: true });
    for (let k = 0; k < 2 + (i % 2); k += 1) a.lathe([[0.026, 0], [0.034, 0.004], [0.038, 0.06], [0.034, 0.06]], [x, 0.03, 0.438 + k * 0.042], POTS[(i + 2) % POTS.length]!, 12, { ...GLOSSY, isOpen: true });
  });
  return a;
};

const menuTablets = (): Carver => {
  const a = new Carver(1354, 0.1);
  a.box([1.9, 0.03, 0.045], [0, 0, 0.56], DARK, 0.006);
  a.box([1.9, 0.03, 0.045], [0, 0, 0], DARK, 0.006);
  along(13, 1.82, (x, i) => {
    const isRed = i % 5 === 2;
    a.box([0.115, 0.016, 0.48], [x, -0.014 - (i % 2) * 0.004, 0.28], isRed ? RED : blend(CEDAR[1], PAPER, 0.25 + a.random() * 0.4), 0.004, { ...GLOSSY, turn: [0, (a.random() - 0.5) * 0.035, 0] });
    for (let k = 0; k < 4; k += 1) {
      const z = 0.43 - k * 0.088;
      const ink = isRed ? PAPER : INK;
      a.box([0.058, 0.004, 0.009], [x, -0.026, z], ink);
      a.box([0.009, 0.004, 0.05], [x + (k % 2 ? 0.014 : -0.012), -0.026, z - 0.012], ink);
      a.box([0.044, 0.004, 0.008], [x, -0.026, z - 0.03], ink, 0, { turn: [0, k % 2 ? 0.5 : -0.35, 0] });
    }
  });
  return a;
};

const noodleTable = (): Carver => {
  const a = new Carver(1355, 0.4);
  const [w, d, top] = [1.7, 0.6, 0.86];
  a.box([w, d, 0.06], [0, 0, top - 0.03], CEDAR[1], 0.012, GLOSSY);
  for (const x of [-0.76, 0.76]) for (const y of [-0.22, 0.22]) a.box([0.07, 0.07, top - 0.06], [x, y, (top - 0.06) / 2], CEDAR[2], 0.01);
  a.box([w - 0.1, 0.04, 0.09], [0, -0.23, top - 0.12], CEDAR[2], 0.008);
  a.box([w - 0.12, d - 0.1, 0.03], [0, 0, 0.24], CEDAR[2], 0.006);
  a.at([-0.48, 0.02, top], [0, 0, 0.1], () => {
    a.box([0.3, 0.24, 0.05], [0, 0, 0.025], IRON, 0.012);
    for (const x of [-0.13, 0.13]) a.box([0.03, 0.18, 0.28], [x, 0, 0.18], 0x7a1f1c, 0.012, GLOSSY);
    for (const [y, z] of [[-0.032, 0.17], [0.034, 0.17], [-0.01, 0.255]] as const) a.cylinder(0.03, 0.24, [-0.12, y, z], TIN, 0, 14, { turn: [0, Math.PI / 2, 0], code: CHROME_CODE });
    a.tube([[0.145, 0.0, 0.2], [0.2, 0, 0.2], [0.2, -0.09, 0.26], [0.26, -0.09, 0.26]], 0.009, TIN, 7, { code: CHROME_CODE });
    a.ball(0.02, [0.27, -0.09, 0.26], RED, 2, GLOSSY);
    for (let i = 0; i < 20; i += 1) {
      const x = -0.1 + i * 0.0105;
      a.tube([[x, -0.05, 0.155], [x, -0.095, 0.1], [x + (a.random() - 0.5) * 0.006, -0.12, 0.05], [x + (a.random() - 0.5) * 0.012, -0.17 - a.random() * 0.03, 0.012]], 0.0036, blend(0xf3d58c, 0xfbeab8, a.random()), 5);
    }
    a.box([0.21, 0.13, 0.006], [0, 0.085, 0.235], 0xf5dfa6, 0.002, { turn: [-0.7, 0, 0] });
  });
  a.box([0.52, 0.36, 0.05], [0.44, 0.03, top + 0.025], CEDAR[0], 0.006);
  a.box([0.47, 0.31, 0.02], [0.44, 0.03, top + 0.043], 0xf4ecd9);
  for (let i = 0; i < 6; i += 1) noodleNest(a, [0.285 + (i % 3) * 0.155, -0.045 + Math.floor(i / 3) * 0.15, top + 0.052], 0.066, 13, 0.0042);
  for (let k = 0; k < 3; k += 1) {
    a.box([0.54, 0.38, 0.055], [0.42, 0, 0.29 + k * 0.066], CEDAR[k % 3]!, 0.006);
    a.box([0.08, 0.01, 0.02], [0.42, -0.19, 0.295 + k * 0.066], DARK, 0.004);
  }
  a.ball(0.15, [-0.4, 0.02, 0.36], 0xefe2c6, 3, { stretch: [1.15, 0.95, 1], rough: 0.08 });
  a.tube([[-0.4, 0.02, 0.5], [-0.41, 0.01, 0.55]], 0.045, 0xe2d2ae, 9);
  a.ball(0.052, [-0.12, 0.08, top + 0.03], 0xf5e4b8, 2, { stretch: [1.3, 1.1, 0.75] });
  scattered(a, 26, 0.2, (x, y) => a.ball(0.006 + a.random() * 0.008, [-0.1 + x, -0.06 + y * 0.7, top], 0xfbf5e6, 1, { stretch: [1.4, 1.4, 0.18] }));
  return a;
};

const nookCurtain = (): Carver => {
  const a = new Carver(1356, 0);
  a.tube([[-0.86, 0, 0], [0.86, 0, 0]], 0.017, CEDAR[2], 8);
  const cloth = 0x1f3355;
  along(4, 1.66, (x, i) => {
    const w = 0.4;
    const rows = Array.from({ length: 6 }, (_, row) => Array.from({ length: 6 }, (__, k): Vec => {
      const [u, v] = [k / 5 - 0.5, row / 5];
      return [x + u * w, -0.012 - 0.022 * Math.sin(u * 9 + i * 1.7) * v, 0.012 - v * 0.62];
    }));
    a.sheet(rows, [0, 5, 0], () => ({ color: cloth }), 80);
    a.ring(0.105, 0.012, [x, -0.036, -0.3], PAPER, 20, 4, [Math.PI / 2, 0, 0], i === 3 ? 4.6 : TAU);
    if (i === 1) for (const z of [-0.27, -0.3, -0.33]) a.tube([[x - 0.06, -0.037, z], [x - 0.02, -0.037, z + 0.012], [x + 0.02, -0.037, z - 0.012], [x + 0.06, -0.037, z]], 0.006, PAPER, 4);
    if (i === 2) for (const s of [-1, 0, 1]) a.tube([[x + s * 0.03, -0.037, -0.36], [x + s * 0.03 + 0.014, -0.037, -0.32], [x + s * 0.03 - 0.008, -0.037, -0.28], [x + s * 0.03 + 0.008, -0.037, -0.24]], 0.006, PAPER, 4);
    if (i === 0) a.ball(0.04, [x, -0.036, -0.3], PAPER, 2, { stretch: [1, 0.15, 1] });
  });
  return a;
};

const luckyCat = (): Carver => {
  const a = new Carver(1357, 0.1);
  const white = 0xfaf3e6;
  a.lathe([[0.07, 0], [0.085, 0.01], [0.09, 0.06], [0.066, 0.13], [0.05, 0.15]], [0, 0, 0], white, 20, { ...GLOSSY, isOpen: true });
  a.ball(0.075, [0, -0.005, 0.2], white, 3, { ...GLOSSY, stretch: [1.12, 0.95, 0.9] });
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
  for (let i = 0; i < 16; i += 1) {
    const [x, y] = [-0.2 + (i % 8) * 0.057, -0.08 + Math.floor(i / 8) * 0.13];
    a.tube([[x, y, 0.08], [x, y + 0.01, 0.34]], 0.017, 0xf4f4e2, 7, GLOSSY);
    a.ball(0.02, [x, y, 0.35], 0xe6e6c8, 1);
    for (const lean of [-0.05, 0.03]) a.tube([[x, y + 0.01, 0.33], [x + lean * 0.4, y, 0.47], [x + lean + 0.02, y - 0.03, 0.62 + a.random() * 0.06]], 0.0105, any(a, LEAVES), 6);
  }
  return a;
};

const waterStation = (): Carver => {
  const a = new Carver(1359, 0.25);
  a.box([0.5, 0.36, 0.05], [0, 0, 0.8], OAK, 0.012, GLOSSY);
  a.box([0.44, 0.3, 0.74], [0, 0, 0.4], 0x37302e, 0.01);
  for (const x of [-0.12, 0.12]) a.box([0.2, 0.012, 0.6], [x, -0.155, 0.42], 0x423734, 0.004);
  a.lathe([[0.075, 0], [0.085, 0.01], [0.088, 0.2], [0.07, 0.24], [0.072, 0.25]], [-0.1, 0.03, 0.825], 0xbcd6dc, 18, { ...GLOSSY, isOpen: true });
  a.cylinder(0.076, 0.02, [-0.1, 0.03, 1.074], CEDAR[1], 0.005, 16, GLOSSY);
  a.tube([[-0.1, -0.06, 0.87], [-0.1, -0.1, 0.87], [-0.1, -0.105, 0.85]], 0.009, BRASS, 6, { code: CHROME_CODE });
  for (let i = 0; i < 6; i += 1) a.lathe([[0.027, 0], [0.034, 0.075], [0.031, 0.075], [0.025, 0.006]], [0.07 + (i % 2) * 0.09, -0.07 + (i >> 1) * 0.085, 0.825], 0xd9ecee, 12, { ...GLOSSY, isOpen: true });
  return a;
};

export const LARDER = {
  cutting_bench: cuttingBench,
  stove_bench: stoveBench,
  bowl_shelf: bowlShelf,
  menu_tablets: menuTablets,
  noodle_table: noodleTable,
  nook_curtain: nookCurtain,
  lucky_cat: luckyCat,
  cat_paw: catPaw,
  scallion_crate: crate,
  water_station: waterStation,
} as const;
