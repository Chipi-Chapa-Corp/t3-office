import { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON, LIT } from "../../world/shopJoinery.ts";
import { GLOSSY, noodleNest, scattered } from "../kitchen/ingredients.ts";
import { sweep, trackAround } from "../kitchen/sweep.ts";
import { fingerTiles } from "./counter.ts";
import { HEARTH } from "./sizes.ts";

const TAU = Math.PI * 2;
const TIN = 0xd5dadb;
const COPPER = 0xd98a5c;
const FLAMES = [0xffb03a, 0xff8a2c, 0xffd977] as const;
const GRATE = 0x2a2c31;

function burner(a: Carver, x: number, radius: number, z: number): void {
  a.lathe([[radius + 0.05, 0], [radius + 0.05, 0.012], [radius, 0.016]], [x, 0, z], 0x3a3d43, 24, { isOpen: true });
  for (let i = 0; i < 18; i += 1) {
    const [turn, tall] = [(i / 18) * TAU, 0.06 + a.random() * 0.035];
    a.lathe([[0.017, 0], [0.012, tall * 0.5], [0, tall]], [x + Math.cos(turn) * radius * 0.78, Math.sin(turn) * radius * 0.78, z + 0.01], any(a, FLAMES), 5, LIT);
  }
  for (let i = 0; i < 6; i += 1) {
    const turn = (i / 6) * TAU;
    a.box([radius * 0.5, 0.022, 0.03], [x + Math.cos(turn) * radius * 0.92, Math.sin(turn) * radius * 0.92, z + 0.085], GRATE, 0.004, { turn: [0, 0, turn] });
    a.box([0.022, 0.022, 0.085], [x + Math.cos(turn) * radius * 1.12, Math.sin(turn) * radius * 1.12, z + 0.045], GRATE, 0.004, { turn: [0, 0, turn] });
  }
}

export const hearth = (): Carver => {
  const a = new Carver(1321, 0.4);
  const { half: [w, d], radius, top } = HEARTH;
  const track = trackAround([[-w, -d], [w, -d], [w, d], [-w, d]], radius, true, 8);
  sweep(a, track, [[-0.05, 0], [-0.05, 0.1]], () => ({ color: 0x1d1b1d }));
  sweep(a, track, [[0, 0.1], [0, top - 0.06]], () => ({ color: 0x16293d }));
  fingerTiles(a, track, [0.11, top - 0.07], 3, 0.062);
  const outline = track.stations.slice(0, -1).map(({ at: [x, y], out: [ox, oy] }): [number, number] => [x + ox * 0.03, y + oy * 0.03]);
  a.plate(outline, 0.055, [0, 0, top - 0.055], 0x8f979c, 0.01, GLOSSY);
  const rim = track.stations.slice(0, -1).map(({ at: [x, y], out: [ox, oy] }): Vec => [x + ox * 0.045, y + oy * 0.045, top - 0.03]);
  a.tube(rim, 0.016, BRASS, 7, { isClosed: true, code: CHROME_CODE });
  burner(a, -0.5, 0.27, top);
  burner(a, 0.5, 0.3, top);
  for (const [i, x] of [-0.72, -0.5, -0.28, 0.28, 0.5, 0.72].entries()) {
    a.cylinder(0.032, 0.03, [x, -d - 0.008, top - 0.13], 0xb5382a, 0.007, 12, { ...GLOSSY, turn: [Math.PI / 2, 0, 0] });
    a.box([0.008, 0.016, 0.036], [x, -d - 0.042, top - 0.13], 0xf4ead2, 0.002, { turn: [0, i * 0.5, 0] });
  }
  return a;
};

function potWall(a: Carver, radius: number, height: number, color: number, code: number): void {
  const dent = [0, 0.004, -0.002, 0.003, 0] as const;
  a.lathe([[radius - 0.03, 0], [radius - 0.006, 0.01], ...dent.map((out, i): [number, number] => [radius + out, 0.035 + (i / 4) * (height - 0.06)]), [radius + 0.018, height - 0.012], [radius + 0.02, height], [radius + 0.004, height + 0.004]], [0, 0, 0], color, 32, { code, smooth: 60, isOpen: true });
  a.lathe([[radius + 0.004, height + 0.004], [radius - 0.008, height - 0.01], [radius - 0.012, 0.02]], [0, 0, 0], blend(color, 0, 0.25), 32, { smooth: 60, isOpen: true });
  for (const side of [-1, 1]) a.at([side * (radius + 0.004), 0, height * 0.72], [0, 0, side > 0 ? 0 : Math.PI], () => a.tube([[0, -0.075, 0], [0.045, -0.07, 0.006], [0.06, -0.035, 0.01], [0.06, 0.035, 0.01], [0.045, 0.07, 0.006], [0, 0.075, 0]], 0.0115, color, 7, { code }));
}

export const brothPot = (): Carver => {
  const a = new Carver(1322, 0.35);
  const [radius, height, level] = [0.31, 0.44, 0.375];
  potWall(a, radius, height, TIN, CHROME_CODE);
  const sides = 30;
  const rings = [0, 0.09, 0.17, 0.24, radius - 0.01].map((r, k) => Array.from({ length: sides + 1 }, (_, i): Vec => {
    const turn = (i / sides) * TAU;
    return [Math.cos(turn) * r, Math.sin(turn) * r, level + 0.006 * Math.sin(turn * 3 + k * 2)];
  }));
  a.sheet(rings, [0, 0, 0], (row) => ({ color: blend(0xe9b469, 0xb96f2c, row / 3), code: LACQUER_CODE }), 80);
  scattered(a, 34, radius * 0.92, (x, y) => {
    const r = 0.006 + a.random() * 0.018;
    a.lathe([[r, 0], [r * 0.8, 0.004], [0, 0.005]], [x, y, level + 0.006], blend(0xf8c659, 0xfff0c0, a.random()), 9, { ...GLOSSY, isOpen: true });
  });
  a.at([-0.1, 0.09, level], [0.3, 0.2, 0.5], () => {
    a.tube([[-0.1, 0, 0], [0, 0, 0.012], [0.09, 0, 0]], 0.024, 0xf0dcc0, 8);
    for (const y of [-0.017, 0.017]) a.ball(0.03, [0.1, y, 0], 0xf6e8d2, 2);
  });
  for (const [x, y, turn] of [[0.13, 0.04, 0.4], [0.02, -0.13, 1.9]] as const) a.at([x, y, level + 0.004], [0, 0, turn], () => {
    a.tube([[-0.08, 0, 0], [0, 0.01, 0.006], [0.07, 0, 0.004]], 0.015, 0xf2f2da, 8, GLOSSY);
    a.tube([[0.07, 0, 0.004], [0.12, 0.012, 0.01], [0.17, 0.035, 0.018]], 0.014, 0x76a83e, 6, GLOSSY);
  });
  for (const [x, y] of [[-0.17, -0.06], [0.17, -0.1]] as const) {
    a.ball(0.046, [x, y, level - 0.01], 0xe9c58a, 2, { ...GLOSSY, stretch: [1, 1, 0.75] });
    a.ring(0.03, 0.004, [x, y, level + 0.021], 0xc98f4c, 12, 4);
  }
  return a;
};

const BASKETS = Array.from({ length: 6 }, (_, i) => (i / 6) * TAU + 0.26);

export const noodleBoiler = (): Carver => {
  const a = new Carver(1323, 0.35);
  const [radius, height, level] = [0.34, 0.36, 0.3];
  potWall(a, radius, height, COPPER, CHROME_CODE);
  a.lathe([[radius - 0.012, 0], [radius * 0.55, 0.005], [0, 0.002]], [0, 0, level], 0xe9e0c4, 30, { ...GLOSSY, isOpen: true });
  scattered(a, 46, radius * 0.92, (x, y) => a.ball(0.007 + a.random() * 0.013, [x, y, level + 0.004], 0xfaf6e6, 1, { ...GLOSSY, stretch: [1, 1, 0.6] }));
  a.lathe([[radius + 0.01, 0], [radius + 0.01, 0.014], [radius - 0.05, 0.014], [radius - 0.05, 0]], [0, 0, height], COPPER, 30, { code: CHROME_CODE, smooth: 30, isOpen: true });
  for (const turn of BASKETS) a.ring(0.088, 0.009, [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, height + 0.012], COPPER, 18, 6);
  return a;
};

export const basketSpots = BASKETS.map((turn): readonly [number, number, number] => [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, turn]);

function strainer(a: Carver, fill: boolean): void {
  const [mesh, deep] = [0xc9ced1, 0.15];
  for (const [r, z] of [[0.082, 0], [0.078, -0.045], [0.07, -0.09], [0.05, -0.135]] as const) a.ring(r, z === 0 ? 0.0065 : 0.0028, [0, 0, z], mesh, 18, z === 0 ? 6 : 4);
  for (let i = 0; i < 14; i += 1) {
    const turn = (i / 14) * TAU;
    a.tube(([[0.081, 0], [0.078, -0.045], [0.07, -0.09], [0.048, -0.138], [0, -deep]] as const).map(([r, z]): Vec => [Math.cos(turn) * r, Math.sin(turn) * r, z]), 0.0022, mesh, 4);
  }
  a.tube([[0.08, 0, 0], [0.13, 0, 0.022], [0.2, 0, 0.055]], 0.006, mesh, 6, { code: CHROME_CODE });
  a.tube([[0.19, 0, 0.05], [0.34, 0, 0.12]], 0.0145, 0xb07a45, 8, { ...GLOSSY, foot: 0x8a5a34 });
  a.ball(0.016, [0.345, 0, 0.122], 0xb5382a, 2, GLOSSY);
  if (fill) noodleNest(a, [0, 0, -0.1], 0.068, 16, 0.0045);
}

export const strainerFull = (): Carver => {
  const a = new Carver(1324, 0.1);
  strainer(a, true);
  return a;
};

export const strainerHung = (): Carver => {
  const a = new Carver(1325, 0.1);
  a.at([0, 0, 0], [0, -Math.PI / 2, 0], () => a.at([-0.36, 0, 0], [0, 0, 0], () => strainer(a, false)));
  return a;
};

export const ladle = (): Carver => {
  const a = new Carver(1326, 0.08);
  a.tube([[0, 0.02, 0], [0, 0.028, -0.012], [0, 0.012, -0.03], [0, 0, -0.08], [0, 0, -0.34], [0, 0.008, -0.4]], 0.0055, TIN, 6, { code: CHROME_CODE });
  a.lathe([[0, -0.045], [0.034, -0.036], [0.052, -0.014], [0.056, 0.012]], [0, -0.05, -0.4], TIN, 16, { code: CHROME_CODE, smooth: 70, isOpen: true });
  return a;
};

export const rack = (): Carver => {
  const a = new Carver(1327, 0);
  const track = trackAround([[-0.92, -0.42], [0.92, -0.42], [0.92, 0.42], [-0.92, 0.42]], 0.4, true, 8);
  a.tube(track.stations.slice(0, -1).map(({ at: [x, y] }): Vec => [x, y, 0]), 0.017, IRON, 7, { isClosed: true });
  for (const x of [-0.6, 0.6]) {
    a.tube([[x, -0.42, 0], [x, 0.42, 0]], 0.013, IRON, 6);
    for (const y of [-0.42, 0.42]) a.tube([[x, y, 0], [x * 0.94, y * 0.6, 0.78]], 0.0075, IRON, 5);
  }
  for (const [x, count] of [[-0.2, 9], [0.27, 7]] as const) {
    a.tube([[x, -0.42, 0], [x, -0.42, -0.3]], 0.006, 0xc9a86a, 5);
    for (let i = 0; i < count; i += 1) a.ball(x < 0 ? 0.034 : 0.02, [x + (i % 2 ? 0.026 : -0.026), -0.42 + 0.012 * (i % 3), -0.05 - i * 0.031], x < 0 ? 0xf4ead8 : 0xb3241a, 2, { ...(x < 0 ? {} : GLOSSY), stretch: x < 0 ? [1, 1, 0.92] : [0.7, 0.7, 2.1], turn: [0, i % 2 ? 0.7 : -0.7, 0] });
  }
  return a;
};
