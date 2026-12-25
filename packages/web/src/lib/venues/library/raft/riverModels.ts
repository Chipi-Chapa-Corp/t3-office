import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { flames } from "../fire.ts";
import { farCarver, moon, onDome, scatterStars, star, vault } from "../night.ts";
import { REACH, RIPPLE } from "./river.ts";

const TAU = Math.PI * 2;
const LAND = { grass: 0x2f4a34, far: 0x1a2c30, sand: 0x8d7c5c, leaf: 0x2c5038, moss: 0x496a45, bark: 0x3a2c22, clay: 0x7c5a42 } as const;
const WINDOW = 0xffc870;
const SKY = { low: 0x2b4460, high: 0x0a1226 } as const;
const WATER = 0x1c3d4c;
const LONG = REACH + 3;
const FLAT = { turn: [-Math.PI / 2, 0, 0] } as const;
const PROFILE: readonly (readonly [across: number, up: number])[] = [[-1.5, -0.7], [0.4, -0.2], [2, 0.25], [6, 0.8], [16, 1.5], [44, 2.6]];

function land(seed: number, steep = 1): Carver {
  const a = farCarver(seed, 0.6);
  const rows = Array.from({ length: 8 }, (_, i): Vec[] => {
    const y = -LONG / 2 + (i / 7) * LONG;
    const wave = i === 0 || i === 7 ? 0 : (a.random() - 0.5) * 1.4;
    return PROFILE.map(([x, up], j): Vec => [x + (j < 4 ? wave : 0), y, up * (up > 0 ? steep : 1)]);
  });
  a.sheet(rows, [15, 0, -80], (row, column) => ({ color: blend(column < 2 ? LAND.sand : LAND.grass, LAND.far, column < 2 ? 0.25 : column * 0.16 + ((row * 3) % 4) * 0.04) }), 80);
  for (let i = 0; i < 9; i += 1) {
    const y = -LONG / 2 + ((i + 0.5) / 9) * LONG;
    a.ball(2.6 + a.random() * 1.6, [25 + a.random() * 7, y, 3.4 + a.random()], LAND.far, 1, { stretch: [1, 1.1, 1.3], rough: 0.14, smooth: 80 });
  }
  return a;
}

const PUFFS = [[0, 0, 0.8, 0.25], [0.2, 0.1, 0.64, 0.2], [-0.19, -0.12, 0.66, 0.21], [0.04, -0.2, 0.6, 0.17]] as const;

function tree(a: Carver, [x, y, z]: Vec, tall: number, isNear = false): void {
  a.tube([[x, y, z - 0.4], [x + 0.06, y, z + 0.3], [x + 0.15, y, z + tall * 0.35], [x, y + 0.1, z + tall * 0.7]], 0.13 + tall * 0.012, LAND.bark, isNear ? 11 : 7);
  for (const [dx, dy, up, size] of PUFFS) {
    const middle: Vec = [x + dx * tall, y + dy * tall, z + tall * up];
    a.tube([[x + 0.1, y, z + tall * 0.4], [x + dx * tall * 0.5, y + dy * tall * 0.5, z + tall * (up - 0.1)], middle], 0.05 + tall * 0.004, LAND.bark, 6);
    a.ball(tall * size, middle, blend(LAND.leaf, LAND.moss, a.random() * 0.8), isNear ? 3 : 2, { rough: 0.2, smooth: 80, stretch: [1, 1, 0.82] });
    for (let i = 0; isNear && i < 34; i += 1) {
      const [turn, rise] = [a.random() * TAU, Math.asin(a.random() * 1.7 - 0.7)];
      const reach = tall * size * (0.96 + a.random() * 0.14);
      const at: Vec = [middle[0] + Math.cos(turn) * Math.cos(rise) * reach, middle[1] + Math.sin(turn) * Math.cos(rise) * reach, middle[2] + Math.sin(rise) * reach * 0.82];
      a.quad(0.34, 0.24, at, blend(LAND.moss, 0x7c9a5c, a.random() * 0.8), { turn: [a.random() - 0.5, a.random() * TAU, turn + Math.PI / 2] });
    }
  }
}

function trees(): Carver {
  const a = land(1621);
  for (const [x, y, tall] of [[4.5, -7, 7], [7, -2.5, 8.5], [4, 2.4, 6], [8.5, 6, 9], [12, -5.5, 8], [13, 2, 9]] as const) tree(a, [x, y, 0.7], tall);
  return a;
}

function willows(): Carver {
  const a = land(1622);
  for (const [x, y] of [[2.6, -4.5], [3, 4.6]] as const) {
    a.tube([[x + 0.5, y, 0], [x, y, 2.4], [x - 0.8, y, 4]], 0.22, LAND.bark, 7);
    a.ball(2, [x - 0.4, y, 4.7], LAND.moss, 2, { rough: 0.14, smooth: 80, stretch: [1.15, 1.2, 0.72] });
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * TAU;
      const [from, long] = [[x - 0.4 + Math.cos(angle) * 2.1, y + Math.sin(angle) * 2.2], 2.6 + a.random() * 1.6];
      a.tube([[from[0]!, from[1]!, 4.7], [from[0]! + Math.cos(angle) * 0.3, from[1]! + Math.sin(angle) * 0.3, 4.7 - long * 0.5], [from[0]! + Math.cos(angle) * 0.35, from[1]! + Math.sin(angle) * 0.35, 4.7 - long]], 0.11, blend(LAND.moss, LAND.leaf, a.random()), 4);
    }
  }
  tree(a, [10, 0, 1], 7.5);
  return a;
}

function bluff(): Carver {
  const a = land(1623, 2.6);
  for (let i = 0; i < 11; i += 1) {
    const y = -LONG / 2 + (i + 0.5) * (LONG / 11);
    a.ball(1.5 + a.random() * 0.9, [2.6 + a.random() * 1.6, y, 0.6 + a.random() * 1.2], blend(LAND.clay, 0x4a4742, a.random()), 1, { rough: 0.2, stretch: [0.9, 1.1, 1.3] });
  }
  for (const [x, y, tall] of [[7, -6, 6], [8.5, 1, 7.5], [7.5, 7, 6]] as const) tree(a, [x, y, 2], tall);
  return a;
}

function reeds(): Carver {
  const a = land(1624);
  for (let i = 0; i < 120; i += 1) {
    const [x, y, tall] = [-0.8 + a.random() ** 1.4 * 3, (a.random() - 0.5) * LONG * 0.92, 0.9 + a.random() * 0.9];
    a.quad(0.07, tall, [x, y, tall / 2 - 0.35], blend(0x56683d, 0x9a8f56, a.random()), { turn: [0.1 * (a.random() - 0.5), 0, Math.PI / 2 + (a.random() - 0.5)], foot: 0x33452c });
    if (i % 5 === 0) a.cylinder(0.045, 0.24, [x, y, tall - 0.42], 0x6a4329, 0.015, 6);
  }
  for (const [x, y, tall] of [[11, -5, 7], [13, 4, 8]] as const) tree(a, [x, y, 1], tall);
  return a;
}

function house(a: Carver, [x, y, z]: Vec, [wide, deep, tall]: Vec, color: number, lit: readonly number[]): void {
  a.box([deep, wide, tall], [x, y, z + tall / 2], color, 0.03);
  for (const side of [-1, 1]) a.box([deep * 0.68, wide + 0.5, 0.1], [x + (side * deep) / 4 + side * 0.06, y, z + tall + deep * 0.2], 0x3a3130, 0.02, { turn: [0, side * 0.68, 0] });
  a.box([0.5, 0.5, 1.2], [x + deep * 0.2, y + wide * 0.28, z + tall + deep * 0.42], 0x6d4538, 0.02);
  lit.forEach((share, i) => a.box([0.05, 0.55, 0.75], [x - deep / 2 - 0.02, y + share * wide, z + tall * 0.52], WINDOW, 0, { glow: true, foot: i % 2 ? 0xffa94a : WINDOW }));
}

function cabin(): Carver {
  const a = land(1625);
  house(a, [6.5, 1, 0.8], [4.2, 3.4, 2.3], 0x6a5240, [-0.26, 0.24]);
  a.box([4.6, 1.1, 0.12], [-0.6, 1, 0.25], 0x75593f, 0.02);
  for (const x of [-2.6, -0.8, 1]) for (const side of [-1, 1]) a.cylinder(0.08, 1.3, [x, 1 + side * 0.5, -0.8], LAND.bark, 0.01, 7);
  for (const [x, y, tall] of [[10, -5, 8], [9, 7, 7]] as const) tree(a, [x, y, 0.9], tall);
  return a;
}

function village(): Carver {
  const a = land(1626);
  house(a, [5.5, -7.4, 0.7], [4, 3.6, 2.8], 0xb9a98a, [-0.28, 0.28]);
  house(a, [6.2, -2.4, 0.8], [3.6, 3.6, 3.3], 0x7f8f92, [0]);
  house(a, [5.6, 6.6, 0.7], [4.6, 3.8, 2.7], 0xa9745a, [-0.3, 0, 0.3]);
  a.box([3, 3, 4], [9, 2.4, 2.8], 0xd8cfb9, 0.03);
  a.box([2, 2, 2.6], [9, 2.4, 5.8], 0xd8cfb9, 0.03);
  a.lathe([[1.5, 0], [0, 4.4]], [9, 2.4, 7.1], 0x46505a, 4, { turn: [0, 0, Math.PI / 4] });
  a.box([0.05, 0.6, 1.1], [7.97, 2.4, 5.9], WINDOW, 0, { glow: true });
  a.box([2.4, 9, 0.12], [-0.3, 1, 0.2], 0x75593f, 0.02);
  for (const y of [-3, 5]) {
    a.tube([[0.4, y, 0.2], [0.4, y, 2.6]], 0.05, LAND.bark, 6);
    a.ball(0.17, [0.4, y, 2.7], WINDOW, 2, { glow: true });
  }
  return a;
}

function campfire(): Carver {
  const a = land(1627);
  a.at([2.8, 0, 0.4], [0, 0, 0], () => flames(a, [[0.05, 0, 0.95, 0.22], [-0.16, 0.1, 0.62, 0.16], [0.17, -0.12, 0.55, 0.15]]));
  for (const [x, y, turn] of [[2.6, -1.5, 0.1], [2.9, 1.5, -0.2]] as const) a.cylinder(0.2, 1.7, [x - 0.85, y, 0.55], LAND.bark, 0.03, 9, { turn: [0, Math.PI / 2, turn] });
  for (const [x, y, turn, color] of [[3.4, -1.6, 2.6, 0x8c4438], [4.3, -0.4, 1.7, 0x4b6274], [3.7, 1.6, 0.6, 0xa58a4c]] as const) {
    a.at([x, y, 0.45], [0, 0, turn], () => {
      a.lathe([[0.24, 0], [0.27, 0.2], [0.2, 0.62], [0.08, 0.72]], [0, 0, 0.2], color, 10, { smooth: 60 });
      a.ball(0.15, [0, -0.02, 1.06], 0xc99a78, 2, { smooth: 80 });
      a.lathe([[0.3, 0], [0.29, 0.03], [0.15, 0.05], [0.13, 0.17], [0, 0.18]], [0, 0, 1.13], 0x4a3a2b, 12, { smooth: 40 });
      a.tube([[0.1, -0.12, 0.36], [0.14, -0.5, 0.3], [0.14, -0.62, 0]], 0.08, 0x343a48, 6);
      a.tube([[-0.1, -0.12, 0.36], [-0.14, -0.5, 0.3], [-0.14, -0.62, 0]], 0.08, 0x343a48, 6);
    });
  }
  a.box([0.6, 3.4, 0.36], [-1.4, 4.6, -0.12], 0x65503c, 0.1);
  for (const [x, y, tall] of [[7.5, -5, 8], [9, 1, 9], [7, 7, 7]] as const) tree(a, [x, y, 0.9], tall);
  return a;
}

function island(): Carver {
  const a = new Carver(1628, 0.5);
  const rows = Array.from({ length: 5 }, (_, ring) => {
    const share = ring / 4;
    return Array.from({ length: 19 }, (__, i): Vec => {
      const angle = (i / 18) * TAU;
      return [Math.cos(angle) * 4.4 * share, Math.sin(angle) * 15 * share, 0.9 - share ** 2 * 1.6];
    });
  });
  a.sheet(rows, [0, 0, -60], (row) => ({ color: row > 2 ? LAND.sand : blend(LAND.grass, LAND.moss, row * 0.2) }), 80);
  for (const [x, y, tall] of [[0.4, -8, 5.5], [-0.6, -3, 7], [0.8, 2, 8], [-0.3, 7, 6]] as const) tree(a, [x, y, 0.6], tall, true);
  return a;
}

function water(): Carver {
  const a = farCarver(1629, 0);
  const [wide, tiles, columns, steps] = [64, 14, 22, 3];
  const rows = Array.from({ length: tiles * steps + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (__, i): Vec => {
      const x = (i / columns - 0.5) * wide;
      const phase = ((row % steps) / steps) * TAU;
      return [x, (row / steps - tiles / 2) * RIPPLE, 0.045 * Math.sin(phase + x * 0.7) + 0.03 * Math.sin(phase * 2 - x * 0.4)];
    }),
  );
  a.sheet(rows, [0, 0, -400], () => ({ color: WATER }), 80);
  const glints = Array.from({ length: 11 }, () => [(a.random() - 0.62) * 24, a.random() * RIPPLE, 0.2 + a.random() * 0.8, a.random()] as const);
  for (let tile = 0; tile < tiles; tile += 1) {
    for (const [x, y, long, pale] of glints) a.quad(long, 0.035, [x, (tile - tiles / 2) * RIPPLE + y, 0.09], blend(0x6f97a5, 0xf3ecd2, pale), { ...FLAT, glow: true });
  }
  return a;
}

function sky(): Carver {
  const a = farCarver(1630, 0);
  scatterStars(a, 200);
  for (let i = 0; i < 220; i += 1) {
    const along = a.random() * Math.PI;
    const off = (a.random() + a.random() - 1) * 0.17;
    star(a, onDome(Math.PI / 2 + (along > Math.PI / 2 ? 0 : Math.PI) + off / Math.max(0.2, Math.cos(along)), Math.max(0.05, Math.min(along, Math.PI - along))), 0.16 + a.random() * 0.24, blend(0xd8d4ff, 0xfff0dc, a.random()));
  }
  vault(a, SKY.low, SKY.high);
  moon(a, [-66, 100, 37.5], 4.8, 0xfff1cc, SKY.low);
  return a;
}

export const RIVER_MODELS = {
  raft_trees: trees,
  raft_willows: willows,
  raft_bluff: bluff,
  raft_reeds: reeds,
  raft_cabin: cabin,
  raft_village: village,
  raft_campfire: campfire,
  raft_island: island,
  raft_water: water,
  raft_sky: sky,
};
