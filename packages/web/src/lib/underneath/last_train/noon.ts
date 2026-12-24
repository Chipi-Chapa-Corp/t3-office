import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { type Line, ribbon } from "../print.ts";
import { LENGTH } from "./carriages.ts";
import { NOON } from "./sizes.ts";

const [ZENITH, SKY, HAZE, BLAZE, HOLE] = [0x2a6fb4, 0x5b9fd0, 0xbcd9e2, 0xfff3d2, 0x020203] as const;
const [GOLD, GOLD_PALE, GOLD_DEEP, EARTH] = [0xd9a63c, 0xf0cc72, 0xa87322, 0x93692a] as const;
const [COAT, COAT_DARK, BRASS, SACK, STITCH, STRAW, POLE] = [0x3b4a68, 0x1d2638, 0xb48f45, 0xb99b6b, 0x2b2016, 0xe0b95a, 0x6b4a30] as const;
const EAR = [[0.003, 0], [0.016, 0.035], [0.012, 0.09], [0.001, 0.16]] as const;
const SIDES = [-1, 1] as const;
const LIT = { glow: true } as const;
const TAU = Math.PI * 2;
const PANELS = { up: 13, round: 24 } as const;
const MISSING = { up: 8, round: 4 } as const;
const CORDS = [0.24, 0.72] as const;

const PUFFS: readonly (readonly [x: number, z: number, radius: number])[] = [[-2.7, 0.35, 0.62], [-1.6, 0.95, 0.95], [-0.1, 1.35, 1.25], [1.4, 0.9, 0.95], [2.6, 0.4, 0.65]];

const small = ([x, y, z]: Vec): Vec => [x / NOON.scale, y / NOON.scale, z / NOON.scale];
const smaller = (rows: readonly (readonly Vec[])[]): Vec[][] => rows.map((row) => row.map(small));

const slimmer = (line: Line): Line => line.map(([x, z]) => [x / NOON.scale, z / NOON.scale]);

const cloudTop = (grow: number): Line =>
  Array.from({ length: 34 }, (_, i) => {
    const x = -3.3 + (i / 33) * 6.6;
    return [x * grow, PUFFS.reduce((most, [middle, up, radius]) => Math.max(most, Math.abs(x - middle) < radius ? up + Math.sqrt(radius ** 2 - (x - middle) ** 2) : 0), 0.1) * grow];
  });

export const NOON_MODELS = {
  noon_sky: () => {
    const a = new Carver(5601, 0);
    const rows = Array.from({ length: PANELS.up + 1 }, (_, row) => Array.from({ length: PANELS.round + 1 }, (__, column): Vec => {
      const [up, round] = [-0.05 + (row / PANELS.up) ** 1.15 * (Math.PI / 2 + 0.05), (column / PANELS.round) * TAU];
      return [Math.cos(up) * Math.cos(round) * NOON.radius, Math.cos(up) * Math.sin(round) * NOON.radius, Math.sin(up) * NOON.radius];
    }));
    const shades = Array.from({ length: PANELS.up }, (_, row) => {
      const high = row / (PANELS.up - 1);
      return high < 0.16 ? blend(BLAZE, HAZE, high / 0.16) : high < 0.5 ? blend(HAZE, SKY, (high - 0.16) / 0.34) : blend(SKY, ZENITH, (high - 0.5) / 0.5);
    });
    a.sheet(smaller(rows), [0, 0, 400], (row, column) => (row === MISSING.up && column === MISSING.round ? null : { color: shades[row]!, code: GLOW_CODE }), 180);
    const [low, high] = [rows[MISSING.up]!, rows[MISSING.up + 1]!].map((edge) => [edge[MISSING.round]!, edge[MISSING.round + 1]!].map(([x, y, z]): Vec => [x * 1.01, y * 1.01, z * 1.01]));
    a.sheet(smaller([low!, high!]), [0, 0, 400], () => ({ color: HOLE, code: GLOW_CODE }));
    a.sheet(smaller([low!, low!.map(([x, y, z]): Vec => [x * 0.93, y * 0.93, z - 9])]), [0, 0, 400], () => ({ color: blend(SKY, HOLE, 0.25), code: GLOW_CODE }));
    return a;
  },
  noon_sun: () => {
    const a = new Carver(5602, 0);
    a.lathe(slimmer([[0, -3.2], [0.9, -3.08], [1.7, -2.76], [2.4, -2.2], [2.85, -1.45], [3, -0.6], [2.9, 0.3], [2.5, 1.3], [1.9, 2.35], [1.4, 3.2], [1.25, 3.9]]), [0, 0, 0], 0xffffff, 26, { ...LIT, smooth: 90, isOpen: true });
    a.lathe(slimmer([[1.45, 3.7], [1.45, 4.1], [1.3, 4.25], [1.45, 4.45], [1.3, 4.65], [1.45, 4.85], [1.3, 5.05], [1.45, 5.25], [1.1, 5.6], [0.6, 5.9], [0.3, 6.5], [0.16, 6.6]]), [0, 0, 0], BRASS, 20, { smooth: 40 });
    a.tube([small([0, 0, 6.5]), small([0.2, 0, 20]), small([0, 0, 44])], 0.12 / NOON.scale, COAT_DARK, 5);
    return a;
  },
  noon_cloud: () => {
    const a = new Carver(5603, 0);
    const flat = (grow: number, depth: number, color: number, sink: number) =>
      a.sheet(smaller([cloudTop(grow).map(([x, z]): Vec => [x, depth, z + sink]), cloudTop(grow).map(([x]): Vec => [x, depth, sink])]), [0, 9, 0], () => ({ color, code: GLOW_CODE }));
    flat(1, 0, 0xffffff, 0);
    flat(0.82, -0.3, 0xe6edf0, -0.18);
    flat(0.56, -0.6, 0xffffff, -0.3);
    for (const share of CORDS) ribbon(a, slimmer([1.2, 40].map((up) => [(share - 0.48) * 6, up])), 0.05 / NOON.scale, 0x8fa9b6);
    return a;
  },
  prairie: () => {
    const a = new Carver(5604, 0);
    const [near, far, half] = [NOON.near, NOON.radius * 1.05, LENGTH.usual / 2];
    const high = (x: number, share: number) => 0.6 + share * 2.6 + share * 1.7 * Math.sin(x * 0.07 + share * 5) + 0.05 * Math.sin(x * 0.4);
    const furrow = (row: number) => blend(row % 2 ? GOLD : GOLD_DEEP, GOLD_PALE, 0.15 + row * 0.07);
    a.sheet(smaller(Array.from({ length: 13 }, (_, row) => {
      const share = (row / 12) ** 1.7;
      return Array.from({ length: 21 }, (__, column): Vec => [(column / 20 - 0.5) * 2 * far, near + share * (far - near), high((column / 20 - 0.5) * 2 * far, share)]);
    })), [0, 8, -100], (row) => ({ color: furrow(row) }), 60);
    const skirt = (from: readonly [number, number], to: readonly [number, number], inside: Vec) => a.sheet(smaller([-0.1, 0.72].map((z) => [from, to].map(([x, y]): Vec => [x, y, z]))), inside, () => ({ color: GOLD_DEEP }));
    skirt([-half, near], [half, near], [0, 90, 0]);
    for (const side of SIDES) skirt([side * half, NOON.path], [side * half, near], [side * 90, 0, 0]);
    for (const side of SIDES) for (let row = 0; row < 4; row += 1) {
      const [from, to] = [NOON.path + (row / 4) * (near - NOON.path), NOON.path + ((row + 1) / 4) * (near - NOON.path)];
      a.sheet(smaller([from, to].map((y) => [half, 20, far].map((x): Vec => [side * x, y, high(x, 0)]))), [0, 1, -100], () => ({ color: furrow(row + 1) }));
      if (row === 0) skirt([side * half, from], [side * far, from], [side * half, 90, 0]);
    }
    return a;
  },
  wheat_back: () => {
    const a = new Carver(5605, 0);
    a.sheet([[[-1.32, -1.32, -0.02], [1.32, -1.32, -0.02]], [[-1.32, 1.32, 0.1], [1.32, 1.32, 0.1]]], [0, 0, -9], () => ({ color: EARTH }));
    for (let i = 0; i < 90; i += 1) {
      const [x, y, high] = [(a.random() - 0.5) * 2.7, (a.random() - 0.5) * 2.7, 0.6 + a.random() * 0.34];
      const lean = (a.random() - 0.5) * 0.24;
      a.quad(0.013, high, [x, y, high / 2], blend(GOLD, STRAW, a.random()), { turn: [0, lean, 0], sway: 0.6, foot: EARTH });
      a.at([x + Math.sin(lean) * high * 0.5, y - 0.002, high * 0.97], [0, lean * 1.8, 0], () => {
        const color = blend(GOLD_PALE, GOLD_DEEP, a.random() * 0.6);
        a.sheet(SIDES.map((side) => EAR.map(([wide, up]): Vec => [side * wide, 0, up])), [0, 9, 0], () => ({ color }));
      });
    }
    return a;
  },
  scarecrow: () => {
    const a = new Carver(5606, 0.4);
    a.cylinder(0.035, 1.9, [0, 0.06, 0], POLE, 0, 7);
    a.tube([[-0.82, 0.04, 1.32], [0, 0.04, 1.36], [0.42, 0.04, 1.62], [0.66, 0.04, 2.12]], 0.026, POLE, 6);
    a.lathe([[0.32, 0.5], [0.27, 0.62], [0.21, 0.95], [0.24, 1.3], [0.16, 1.44], [0.08, 1.48]], [0, 0, 0], COAT, 14, { smooth: 60, stretch: [1, 0.66, 1] });
    a.tube([[-0.16, 0.02, 1.36], [-0.44, 0.03, 1.33], [-0.7, 0.04, 1.29]], 0.075, COAT, 8);
    a.tube([[0.16, 0.02, 1.38], [0.4, 0.03, 1.6], [0.58, 0.04, 1.94]], 0.075, COAT, 8);
    for (const [x, z, up] of [[-0.7, 1.29, -0.1], [0.58, 1.94, 1.15]] as const) for (let i = 0; i < 9; i += 1) {
      const spread = (i / 8 - 0.5) * 1.1;
      const way = x < 0 ? Math.PI - up + spread : up + spread;
      a.tube([[x, 0.04, z], [x + Math.cos(way) * 0.24, 0.04 - 0.05 * Math.sin(i * 2), z + Math.sin(way) * 0.24]], 0.007, STRAW, 3, { smooth: 180 });
    }
    for (let i = 0; i < 12; i += 1) a.tube([[Math.cos(i) * 0.05, Math.sin(i) * 0.04, 1.47], [Math.cos(i) * 0.15, Math.sin(i) * 0.12 - 0.02, 1.52 - 0.03 * (i % 3)]], 0.006, STRAW, 3, { smooth: 180 });
    for (const side of SIDES) for (let i = 0; i < 4; i += 1) a.ball(0.017, [side * 0.055, -0.15 - (i === 0 ? 0.03 : 0), 0.72 + i * 0.15], BRASS, 1);
    for (const side of SIDES) a.box([0.12, 0.1, 0.02], [side * 0.17, 0, 1.42], BRASS, 0.006);
    a.ball(0.135, [0, -0.01, 1.66], SACK, 2, { stretch: [0.92, 0.9, 1.16], rough: 0.05 });
    a.lathe([[0.075, 0], [0.1, -0.05], [0.12, -0.03]], [0, -0.01, 1.53], SACK, 10, { isOpen: true });
    for (const side of SIDES) for (const slant of SIDES) a.at([side * 0.05, -0.139, 1.7], [0, slant * 0.8, 0], () => a.box([0.055, 0.006, 0.009], [0, 0, 0], STITCH));
    for (let i = 0; i < 6; i += 1) a.box([0.007, 0.006, 0.03], [(i - 2.5) * 0.022, -0.128, 1.605 + Math.abs(i - 2.5) * 0.006], STITCH);
    return a;
  },
} satisfies Recipes;
