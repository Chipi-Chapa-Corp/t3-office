import { Carver } from "../../world/carver.ts";
import { blend, mix, type Vec } from "../../world/sculptor.ts";
import { IRON, LEAVES, LIT, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { OUTLOOK, SLAT } from "./places.ts";
import { heatAt, LINES, PAPER } from "./roast.ts";

const PANEL = 0x2b4744;
const WALL = { half: 4.03, height: 2.8 } as const;
const VIEW = { half: 2.9, low: 0.62 } as const;
export const SKY = { height: 2, travels: 0.62 } as const;

const screen = (): Carver => {
  const a = new Carver(1861, 0.2);
  const { half, low, high } = OUTLOOK;
  const pitch = 0.155;
  const count = Math.floor((WALL.half * 2) / pitch);
  for (let i = 0; i < count; i += 1) {
    const x = (i - (count - 1) / 2) * pitch;
    const color = blend(PANEL, 0x466b64, a.random() * 0.35);
    const parts = Math.abs(x) < half ? [[0, low - 0.02], [high + 0.02, WALL.height]] as const : [[0, WALL.height]] as const;
    for (const [from, to] of parts) a.box([pitch - 0.008, 0.024, to - from], [x, 0, (from + to) / 2], color, 0.004);
  }
  for (const [from, to] of [[0, low - 0.02], [high + 0.02, WALL.height]] as const) a.box([half * 2 + 0.1, 0.02, to - from], [0, 0.021, (from + to) / 2], 0x182624);
  for (const side of SIDES) a.box([WALL.half - half, 0.02, WALL.height], [side * (WALL.half + half) / 2, 0.021, WALL.height / 2], 0x182624);
  a.box([WALL.half * 2, 0.036, 0.13], [0, -0.012, 0.065], WALNUT, 0.008, GLOSSY);
  for (const side of SIDES) a.box([0.1, 0.09, high - low + 0.2], [side * (half + 0.05), -0.01, (low + high) / 2], WALNUT, 0.01, GLOSSY);
  a.box([half * 2 + 0.36, 0.2, 0.05], [0, -0.06, low - 0.025], WALNUT, 0.012, GLOSSY);
  a.box([half * 2 + 0.26, 0.2, 0.2], [0, -0.05, high + 0.12], WALNUT, 0.016, GLOSSY);
  for (const side of SIDES) a.box([0.016, 0.02, high - low], [side * (half - 0.004), -0.012, (low + high) / 2], IRON, 0.003);
  return a;
};

const slat = (): Carver => {
  const a = new Carver(1862, 0.02);
  const wide = OUTLOOK.half * 2 - 0.02;
  a.sheet([0, 0.25, 0.5, 0.75, 1].map((share): Vec[] => [-0.5, 0.5].map((side) => [side * wide, -0.012 * Math.sin(share * Math.PI), (share - 0.5) * SLAT])), [0, 1, 0], () => ({ color: 0x7d8f86 }), 60);
  a.box([wide, 0.006, 0.006], [0, -0.002, -SLAT / 2 + 0.003], 0x5b6b63);
  return a;
};

const handle = (): Carver => {
  const a = enlarged(1863, 0.05);
  a.box([0.5, 0.02, 0.035], [0, -0.006, 0], 0x5b6b63, 0.004, GLOSSY);
  a.tube([[-0.06, -0.014, 0.004], [-0.05, -0.044, 0.004], [0.05, -0.044, 0.004], [0.06, -0.014, 0.004]], 0.006, STEEL, 8);
  return a;
};

const NIGHT_TO_DAY = [[0, 0xffd08a], [0.14, 0xffb27c], [0.27, 0xf08c86], [0.42, 0xa574a8], [0.58, 0x57589a], [0.76, 0x2a3570], [1, 0x151c44]] as const;
const skyAt = (share: number): number => {
  const next = Math.max(1, NIGHT_TO_DAY.findIndex(([from]) => from >= share));
  const [[from, low], [to, high]] = [NIGHT_TO_DAY[next - 1]!, NIGHT_TO_DAY[next]!];
  return blend(low, high, (share - from) / (to - from));
};

const sky = (): Carver => {
  const a = new Carver(1864, 0);
  const rows = 36;
  a.sheet(Array.from({ length: rows + 1 }, (_, row): Vec[] => [-1, 1].map((side) => [side * VIEW.half, 0, (row / rows) * SKY.height])), [0, 1, 0], (row) => ({ color: skyAt((row + 0.5) / rows), code: 215 }), 80);
  for (let i = 0; i < 70; i += 1) {
    const share = 0.62 + 0.36 * Math.sqrt(a.random());
    a.ball(0.0035 + a.random() * 0.004, [(a.random() * 2 - 1) * VIEW.half, -0.006, share * SKY.height], 0xfff6dc, 1, LIT);
  }
  return a;
};

const sun = (): Carver => {
  const a = new Carver(1865, 0);
  a.lathe([[0.19, 0], [0, 0.0005]], [0, 0, 0], 0xffc27a, 40, { ...LIT, turn: [UP, 0, 0], isOpen: true });
  a.lathe([[0.15, 0], [0, 0.0005]], [0, -0.004, 0], 0xfff0c0, 40, { ...LIT, turn: [UP, 0, 0], isOpen: true });
  return a;
};

const mist = (): Carver => {
  const a = enlarged(1866, 0);
  for (let i = 0; i < 9; i += 1) a.ball(0.03 + a.random() * 0.03, [(i - 4) * 0.055, 0, a.random() * 0.008], 0xf7dccb, 1, { stretch: [1.9, 0.5, 0.42] });
  return a;
};

const RIDGE = { half: 2.05, low: 1.12, rise: 0.62 } as const;
export const ridgeAt = (x: number): number => {
  const second = Math.min(1, Math.max(0, x / RIDGE.half / 2 + 0.5)) * PAPER.seconds;
  return RIDGE.low + ((heatAt(LINES.ridge.changes, second) - PAPER.low) / (PAPER.high - PAPER.low)) * RIDGE.rise;
};

function range(a: Carver, depth: number, high: (x: number) => number, tones: readonly [top: number, foot: number], lit: number): void {
  const columns = 72;
  const xs = Array.from({ length: columns + 1 }, (_, i) => (i / columns * 2 - 1) * VIEW.half);
  const layers = [1, 0.86, 0.66, 0.4, 0];
  a.sheet(layers.map((share, layer): Vec[] => xs.map((x, i) => {
    const top = high(x);
    const fold = layer === 0 ? 0 : 0.045 * Math.sin(i * 1.9 + layer * 2.2) * share;
    return [x, depth - (1 - share) * 0.13 + fold * 0.5, mix(VIEW.low, top, share) + fold * 0.35];
  })), [0, 3, 0], (row, column) => {
    const isSunny = Math.sin(column * 1.9 + row * 2.2) > 0.1;
    return { color: blend(blend(tones[0], tones[1], row / 3), lit, isSunny ? 0.34 - row * 0.07 : 0.04) };
  }, 25);
}

function bush(a: Carver, at: Vec, size: number): void {
  a.ball(size, at, blend(LEAVES[1], LEAVES[2], a.random()), 1, { rough: 0.16, stretch: [1.1, 1, 0.92] });
  for (let i = 0; i < 3; i += 1) {
    const turn = a.random() * TAU;
    a.ball(size * 0.17, [at[0] + Math.cos(turn) * size * 0.8, at[1] - Math.abs(Math.sin(turn)) * size * 0.75, at[2] + (a.random() - 0.3) * size], 0xc22a2c, 1);
  }
}

const valley = (): Carver => {
  const a = new Carver(1867, 0);
  range(a, 1.02, ridgeAt, [0x6f6a9c, 0x8a7ba6], 0xffc3a0);
  range(a, 0.82, (x) => 1.16 + 0.07 * Math.sin(x * 2.3 + 1) + 0.05 * Math.sin(x * 5.1), [0x4c6a6c, 0x5d7f74], 0xe8b48a);
  const hill = (x: number, y: number) => 0.74 + (y - 0.14) * 0.62 + 0.05 * Math.sin(x * 1.7 + 0.6) + 0.035 * Math.sin(x * 3.9 + y * 5);
  const terraces = 8;
  const columns = 44;
  for (let step = 0; step < terraces; step += 1) {
    const [near, far] = [0.14 + step * 0.07, 0.14 + (step + 1) * 0.07];
    const line = (y: number, sunk: number): Vec[] => Array.from({ length: columns + 1 }, (_, i): Vec => {
      const x = (i / columns * 2 - 1) * VIEW.half;
      return [x, y + 0.016 * Math.sin(x * 3 + step), hill(x, near) - sunk];
    });
    a.sheet([line(near, 0.09), line(near, 0), line(far, -0.006)], [0, 0.4, -4], (row, column) => ({ color: row === 0 ? blend(0x8a5636, 0x6d4229, a.random()) : blend(0x86a052, 0x6c8a46, (column % 3) / 3) }), 30);
    for (let i = 0; i < 26 - step; i += 1) {
      const x = ((i + 0.5 + (step % 2) * 0.4) / (26 - step) * 2 - 1) * 2.35;
      const isYard = step > 3 && Math.abs(x + 0.62) < 0.42;
      if (!isYard) bush(a, [x, near + 0.034 + 0.016 * Math.sin(x * 3 + step), hill(x, near) + 0.024], 0.036 - step * 0.0018);
    }
  }
  a.at([-0.62, 0.5, hill(-0.62, 0.42) + 0.005], [0, 0, 0.25], () => {
    a.box([0.72, 0.3, 0.03], [0, 0, 0], 0xc49a6c, 0.006);
    a.box([0.3, 0.17, 0.15], [0.12, 0.04, 0.085], 0xf4e8d2, 0.004);
    a.box([0.14, 0.14, 0.11], [-0.1, 0.05, 0.065], 0xe9d8bb, 0.004);
    for (const side of SIDES) a.box([0.34, 0.125, 0.012], [0.12, 0.04 + side * 0.052, 0.186], 0xb5563a, 0.002, { turn: [-side * 0.56, 0, 0] });
    for (let i = 0; i < 9; i += 1) a.tube([[-0.04 + i * 0.04, -0.066, 0.156], [-0.04 + i * 0.04, 0.04, 0.224]], 0.0042, 0x9c4530, 4);
    a.box([0.17, 0.17, 0.01], [-0.1, 0.05, 0.128], 0xa84c34, 0.002, { turn: [0.2, 0, 0] });
    a.box([0.045, 0.006, 0.09], [0.12, -0.047, 0.06], 0x2f5552, 0.001);
    for (const x of [0.03, 0.21]) {
      a.box([0.046, 0.004, 0.046], [x, -0.047, 0.09], 0xffd37a, 0, LIT);
      a.box([0.05, 0.006, 0.004], [x, -0.05, 0.09], WALNUT);
      a.box([0.004, 0.006, 0.05], [x, -0.05, 0.09], WALNUT);
    }
    a.box([0.3, 0.08, 0.006], [0.12, -0.085, 0.132], 0x8a5636, 0.001, { turn: [0.16, 0, 0] });
    for (const x of [-0.02, 0.12, 0.26]) a.cylinder(0.005, 0.12, [x, -0.118, 0.01], WALNUT, 0, 6);
    a.box([0.035, 0.035, 0.09], [0.21, 0.08, 0.23], 0xe9d8bb, 0.003);
    a.box([0.16, 0.12, 0.006], [-0.25, -0.05, 0.018], OAK, 0.001);
    scattered(a, 40, 0.055, (x, y) => a.ball(0.0046, [-0.25 + x * 1.3, -0.05 + y, 0.022], blend(0xd9c48a, 0xb8a060, a.random()), 1));
    for (const x of [0.32, 0.345]) a.box([0.012, 0.012, 0.075], [x, -0.1, 0.05], 0xf4e8d2, 0.002);
  });
  for (const [x, y, tall] of [[-1.2, 0.56, 0.34], [0.0, 0.62, 0.3], [1.5, 0.5, 0.36], [1.68, 0.58, 0.28]] as const) {
    const foot = hill(x, y) - 0.02;
    a.tube([[x, y, foot], [x + 0.015, y, foot + tall * 0.5], [x + 0.005, y, foot + tall]], 0.008, 0x8a6a4a, 6);
    for (let i = 0; i < 7; i += 1) a.leaf(0.15, 0.034, [x + 0.005, y, foot + tall], [0.5, 0, i * 0.9], LEAVES[1], LEAVES[2], 0.1);
  }
  const road = Array.from({ length: 15 }, (_, i): Vec => {
    const y = 0.13 + (i / 14) * 0.4;
    const x = 0.95 + 0.24 * Math.sin(i * 0.75) - (i / 14) * 0.95;
    return [x, y, hill(x, y - 0.03) + 0.016];
  });
  for (let i = 1; i < road.length; i += 1) a.tube([road[i - 1]!, road[i]!], 0.017 - i * 0.0006, 0xd7a574, 5);
  for (const side of SIDES) a.at([side * 1.52, 0.09, 0.79], [0, 0, 0], () => {
    for (let branch = 0; branch < 3; branch += 1) {
      const lean = -side * (0.1 + branch * 0.16);
      const at = (share: number): Vec => [lean * share, 0.02 * branch, share * (0.5 - branch * 0.1)];
      a.tube([at(0), at(0.5), at(1)], 0.008, 0x6d5136, 6);
      for (let i = 1; i <= 4; i += 1) {
        for (const way of SIDES) a.leaf(0.13, 0.055, at(i / 4), [0.35, 0, way * 1.2 + lean], LEAVES[1], LEAVES[0], 0.12);
        for (let k = 0; k < 3; k += 1) a.ball(0.013, [at(i / 4)[0] + Math.cos(k * 2.1 + i) * 0.018, at(i / 4)[1] - 0.012, at(i / 4)[2] + Math.sin(k * 2.1 + i) * 0.016], k === i % 4 ? 0xe0902e : 0xc4242c, 2, GLOSSY);
      }
    }
  });
  return a;
};

const sprout = (): Carver => {
  const a = enlarged(1868, 0.05);
  a.lathe([[0.024, 0], [0.032, 0.004], [0.038, 0.05], [0.041, 0.054], [0.036, 0.055], [0.033, 0.046], [0, 0.046]], [0, 0, 0], 0xb0603c, 20, { isOpen: true, smooth: 60 });
  a.tube([[0, 0, 0.044], [0.003, 0.002, 0.075], [0, 0, 0.1]], 0.0026, 0x7d9a4c, 6);
  for (let i = 0; i < 4; i += 1) a.leaf(0.05 - (i >> 1) * 0.012, 0.024, [0, 0, 0.088 + (i >> 1) * 0.012], [0.4, 0, i * Math.PI + (i >> 1) * UP], LEAVES[1], LEAVES[0], 0.1);
  return a;
};

export const VALLEY = { screen, slat, slat_handle: handle, sky, sun, mist, valley, sprout } as const;
