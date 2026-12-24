import { Carver, type Finish } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, IRON, LIT } from "../../world/shopJoinery.ts";
import { GLOSSY, scattered } from "../kitchen/ingredients.ts";
import { sweep, trackAround } from "../kitchen/sweep.ts";
import { fingerTiles } from "./counter.ts";
import { HEARTH } from "./sizes.ts";

const TAU = Math.PI * 2;
const TIN = 0xd5dadb;
const COPPER = 0xd98a5c;
const FLAMES = [0xffb03a, 0xff8a2c, 0xffd977] as const;
const GRATE = 0x2a2c31;

export const burner = (): Carver => {
  const a = new Carver(1320, 0.1);
  const radius = 0.29;
  a.lathe([[radius + 0.05, 0], [radius + 0.05, 0.012], [radius, 0.016]], [0, 0, 0], 0x3a3d43, 20, { isOpen: true });
  for (let i = 0; i < 16; i += 1) {
    const [turn, tall] = [(i / 16) * TAU, 0.06 + a.random() * 0.035];
    a.lathe([[0.017, 0], [0.012, tall * 0.5], [0, tall]], [Math.cos(turn) * radius * 0.78, Math.sin(turn) * radius * 0.78, 0.01], any(a, FLAMES), 4, LIT);
  }
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * TAU;
    a.box([radius * 0.5, 0.022, 0.03], [Math.cos(turn) * radius * 0.92, Math.sin(turn) * radius * 0.92, 0.085], GRATE, 0, { turn: [0, 0, turn] });
    a.box([0.022, 0.022, 0.085], [Math.cos(turn) * radius * 1.12, Math.sin(turn) * radius * 1.12, 0.045], GRATE, 0, { turn: [0, 0, turn] });
  }
  return a;
};

export const hearth = (): Carver => {
  const a = new Carver(1321, 0.4);
  const { half: [w, d], radius, top } = HEARTH;
  const track = trackAround([[-w, -d], [w, -d], [w, d], [-w, d]], radius, true, 6);
  sweep(a, track, [[-0.05, 0], [-0.05, 0.1]], () => ({ color: 0x1d1b1d }));
  sweep(a, track, [[0, 0.1], [0, top - 0.06]], () => ({ color: 0x16293d }));
  fingerTiles(a, track, [0.11, top - 0.07], 2, 0.1);
  const outline = track.stations.slice(0, -1).map(({ at: [x, y], out: [ox, oy] }): [number, number] => [x + ox * 0.03, y + oy * 0.03]);
  a.plate(outline, 0.055, [0, 0, top - 0.055], 0x8f979c, 0.01, GLOSSY);
  const rim = track.stations.slice(0, -1).map(({ at: [x, y], out: [ox, oy] }): Vec => [x + ox * 0.045, y + oy * 0.045, top - 0.03]);
  a.tube(rim, 0.016, BRASS, 5, { isClosed: true, code: CHROME_CODE });
  for (const [i, x] of [-0.72, -0.5, -0.28, 0.28, 0.5, 0.72].entries()) {
    a.cylinder(0.032, 0.03, [x, -d - 0.008, top - 0.13], 0xb5382a, 0, 10, { ...GLOSSY, turn: [Math.PI / 2, 0, 0] });
    a.box([0.008, 0.016, 0.036], [x, -d - 0.042, top - 0.13], 0xf4ead2, 0, { turn: [0, i * 0.5, 0] });
  }
  return a;
};

function potWall(a: Carver, radius: number, height: number, color: number): void {
  const sides = 26;
  a.lathe([[radius - 0.03, 0], [radius - 0.004, 0.014], [radius + 0.003, height * 0.5], [radius, height - 0.03], [radius + 0.02, height - 0.008], [radius + 0.004, height + 0.004]], [0, 0, 0], color, sides, { code: CHROME_CODE, smooth: 60, isOpen: true });
  a.lathe([[radius + 0.004, height + 0.004], [radius - 0.01, height - 0.014], [radius - 0.012, height - 0.1]], [0, 0, 0], blend(color, 0, 0.25), sides, { smooth: 60, isOpen: true });
  for (const side of [-1, 1]) a.at([side * (radius + 0.004), 0, height * 0.72], [0, 0, side > 0 ? 0 : Math.PI], () => a.tube([[0, -0.075, 0], [0.052, -0.066, 0.008], [0.06, 0, 0.01], [0.052, 0.066, 0.008], [0, 0.075, 0]], 0.0115, color, 5, { code: CHROME_CODE }));
}

export const brothPot = (): Carver => {
  const a = new Carver(1322, 0.35);
  const [radius, height, level] = [0.31, 0.44, 0.375];
  potWall(a, radius, height, TIN);
  a.lathe([[radius - 0.01, 0.004], [0.22, 0.002], [0.12, 0.006], [0, 0.004]], [0, 0, level], 0xd08a3e, 26, { ...GLOSSY, isOpen: true });
  scattered(a, 18, radius * 0.92, (x, y) => {
    const r = 0.009 + a.random() * 0.02;
    a.lathe([[r, 0], [r * 0.8, 0.004], [0, 0.005]], [x, y, level + 0.007], blend(0xf8b23a, 0xffe0a0, a.random()), 7, { ...GLOSSY, isOpen: true });
  });
  a.at([-0.1, 0.09, level], [0.3, 0.2, 0.5], () => {
    a.tube([[-0.1, 0, 0], [0, 0, 0.012], [0.09, 0, 0]], 0.024, 0xf0dcc0, 7);
    for (const y of [-0.017, 0.017]) a.ball(0.03, [0.1, y, 0], 0xf6e8d2, 1);
  });
  for (const [x, y, turn] of [[0.13, 0.04, 0.4], [0.02, -0.13, 1.9]] as const) a.at([x, y, level + 0.004], [0, 0, turn], () => {
    a.tube([[-0.08, 0, 0], [0.07, 0, 0.004]], 0.015, 0xf2f2da, 6, GLOSSY);
    a.tube([[0.07, 0, 0.004], [0.17, 0.035, 0.018]], 0.014, 0x76a83e, 5, GLOSSY);
  });
  return a;
};

const BASKETS = Array.from({ length: 6 }, (_, i) => (i / 6) * TAU + 0.26);

export const noodleBoiler = (): Carver => {
  const a = new Carver(1323, 0.35);
  const [radius, height, level] = [0.34, 0.36, 0.3];
  potWall(a, radius, height, COPPER);
  a.lathe([[radius - 0.012, 0], [radius * 0.55, 0.005], [0, 0.002]], [0, 0, level], 0xe9e0c4, 26, { ...GLOSSY, isOpen: true });
  scattered(a, 18, radius * 0.92, (x, y) => {
    const r = 0.01 + a.random() * 0.016;
    a.lathe([[r, 0], [r * 0.7, r * 0.5], [0, r * 0.65]], [x, y, level + 0.004], 0xfaf6e6, 7, { ...GLOSSY, isOpen: true });
  });
  a.lathe([[radius + 0.01, 0], [radius + 0.01, 0.014], [radius - 0.05, 0.014]], [0, 0, height], COPPER, 26, { code: CHROME_CODE, smooth: 30, isOpen: true });
  for (const turn of BASKETS) a.ring(0.088, 0.008, [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, height + 0.012], COPPER, 12, 4);
  return a;
};

export const basketSpots = BASKETS.map((turn): readonly [number, number, number] => [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, turn]);

export const strainer = (): Carver => {
  const a = new Carver(1324, 0.1);
  const [mesh, deep] = [0xc9ced1, 0.15];
  a.good("strainer", () => {
    for (const [r, z] of [[0.082, 0], [0.078, -0.045], [0.07, -0.09], [0.05, -0.135]] as const) a.ring(r, z === 0 ? 0.0065 : 0.0028, [0, 0, z], mesh, 16, z === 0 ? 5 : 3);
    for (let i = 0; i < 12; i += 1) {
      const turn = (i / 12) * TAU;
      a.tube(([[0.081, 0], [0.078, -0.045], [0.07, -0.09], [0.048, -0.138], [0, -deep]] as const).map(([r, z]): Vec => [Math.cos(turn) * r, Math.sin(turn) * r, z]), 0.0024, mesh, 3);
    }
    a.tube([[0.08, 0, 0], [0.13, 0, 0.022], [0.2, 0, 0.055]], 0.006, mesh, 6, { code: CHROME_CODE });
    a.tube([[0.19, 0, 0.05], [0.34, 0, 0.12]], 0.0145, 0xb07a45, 8, { ...GLOSSY, foot: 0x8a5a34 });
    a.ball(0.016, [0.345, 0, 0.122], 0xb5382a, 1, GLOSSY);
  });
  return a;
};

const LYING: Vec = [Math.PI / 2, 0, 0];

export const ladle = (): Carver => {
  const a = new Carver(1326, 0.08);
  a.good("ladle", () => {
    a.tube([[0, 0.02, 0], [0, 0.028, -0.012], [0, 0.012, -0.03], [0, 0, -0.08], [0, 0, -0.34], [0, 0.008, -0.4]], 0.0055, TIN, 6, { code: CHROME_CODE });
    a.lathe([[0, -0.045], [0.034, -0.036], [0.052, -0.014], [0.056, 0.012]], [0, -0.05, -0.4], TIN, 16, { code: CHROME_CODE, smooth: 70, isOpen: true });
  }, LYING);
  return a;
};

export const rack = (): Carver => {
  const a = new Carver(1327, 0);
  const track = trackAround([[-0.92, -0.42], [0.92, -0.42], [0.92, 0.42], [-0.92, 0.42]], 0.4, true, 6);
  a.tube(track.stations.slice(0, -1).map(({ at: [x, y] }): Vec => [x, y, 0]), 0.017, IRON, 5, { isClosed: true });
  for (const x of [-0.6, 0.6]) {
    a.tube([[x, -0.42, 0], [x, 0.42, 0]], 0.013, IRON, 6);
    for (const y of [-0.42, 0.42]) a.tube([[x, y, 0], [x * 0.94, y * 0.6, 0.78]], 0.0075, IRON, 5);
  }
  return a;
};

const braid = (kind: "garlic" | "chilies", seed: number, count: number, tone: number, size: number, stretch: Vec, lean: number, finish: Finish) => (): Carver => {
  const a = new Carver(seed, 0);
  a.good(kind, () => {
    a.tube([[0, 0, 0], [0, 0, -0.3]], 0.006, 0xc9a86a, 4);
    for (let i = 0; i < count; i += 1) a.ball(size, [i % 2 ? 0.026 : -0.026, 0.012 * (i % 3), -0.05 - i * 0.031], tone, 1, { ...finish, stretch, turn: [0, i % 2 ? lean : -lean, 0] });
  }, LYING);
  return a;
};

export const garlicBraid = braid("garlic", 1329, 9, 0xf4ead8, 0.036, [1, 1, 0.92], 0.7, {});
export const chiliBraid = braid("chilies", 1330, 8, 0xb3241a, 0.02, [0.7, 0.7, 2.1], 0.7, GLOSSY);
