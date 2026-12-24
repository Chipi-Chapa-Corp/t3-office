import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";

const { cream, ink, amber, orange, oak, walnut, leaf, red, lemon, pink, lilac, white, navy, stone, sand } = PAINT;
const SIDES = [-1, 1] as const;
const TAU = Math.PI * 2;
const MOSS = 0x6f7f5a;
const RUBBER = 0x2c3038;
const CHROME = 0xc9ced4;

function fruitCrates(): Carver {
  const a = new Carver(91, 0.5);
  a.mirrored(() => {
    a.box([0.06, 0.06, 0.78], [0.8, 0.3, 0.39], walnut);
    a.box([0.06, 0.06, 0.4], [0.8, -0.32, 0.2], walnut);
    a.box([0.05, 0.72, 0.05], [0.8, 0, 0.56], walnut, 0, { turn: [0.55, 0, 0] });
  });
  const goods = [red, orange, 0x8cc859, lemon, 0x7d5a8c, 0xc9d86a] as const;
  for (const [row, y, z] of [[0, -0.2, 0.42], [1, 0.2, 0.68]] as const) {
    a.at([0, y, z], [0.4, 0, 0], () => {
      a.box([1.64, 0.42, 0.03], [0, 0, 0.02], oak);
      for (const s of SIDES) a.box([1.64, 0.025, 0.14], [0, s * 0.2, 0.08], oak);
      a.mirrored(() => {
        for (const [x, thick] of [[0.28, 0.05], [0.81, 0.025]] as const) a.box([thick, 0.4, 0.14], [x, 0, 0.08], oak);
      });
      for (let i = 0; i < 18; i += 1) {
        const [crate, k] = [Math.floor(i / 6), i % 6];
        a.good("fruit", () => a.ball(0.085, [(crate - 1) * 0.56 - 0.15 + (k % 3) * 0.15, -0.09 + Math.floor(k / 3) * 0.18, 0.13 + (k % 2) * 0.02], goods[row * 3 + crate]!, 1));
      }
    });
  }
  a.box([0.3, 0.015, 0.2], [0.56, -0.5, 0.52], ink, 0, { turn: [0.4, 0, 0] });
  return a;
}

function flowerBuckets(): Carver {
  const a = new Carver(92, 0.5);
  const blooms = [pink, lemon, lilac, white, red] as const;
  a.box([1.5, 0.32, 0.3], [0, 0.22, 0.15], oak, 0.01);
  for (let i = 0; i < 5; i += 1) {
    const isBack = i % 2 === 0;
    const [x, y, z] = [(i - 2) * 0.35, isBack ? 0.22 : -0.18, isBack ? 0.3 : 0];
    a.lathe([[0.1, 0], [0.14, 0.26]], [x, y, z], stone, 10);
    a.good("bouquet", () => {
      a.ball(0.17, [x, y, z + 0.34], leaf, 1, { stretch: [1, 1, 0.8] });
      for (let k = 0; k < 6; k += 1) {
        const t = (k / 6) * TAU + i;
        a.ball(0.06, [x + Math.cos(t) * 0.12, y + Math.sin(t) * 0.12, z + 0.45 + (k % 2) * 0.05], blooms[i]!, 1);
      }
    });
  }
  return a;
}

function moped(): Carver {
  const a = new Carver(93, 0.4);
  const paint = { paint: true } as const;
  a.at([0, 0, 0], [0, 0.1, 0], () => {
    for (const [y, r] of [[-0.62, 0.22], [0.56, 0.22]] as const) {
      a.ring(r - 0.045, 0.05, [0, y, r], RUBBER, 16, 6, [0, Math.PI / 2, 0]);
      a.at([0, y, r], [0, Math.PI / 2, 0], () => a.cylinder(0.12, 0.07, [0, 0, -0.035], CHROME, 0, 10));
    }
    a.ball(0.3, [0, 0.5, 0.46], white, 2, { ...paint, stretch: [0.72, 1.35, 0.8] });
    a.box([0.3, 0.62, 0.07], [0, -0.12, 0.24], white, 0.02, paint);
    a.box([0.42, 0.06, 0.62], [0, -0.42, 0.56], white, 0.025, { ...paint, turn: [0.16, 0, 0] });
    a.ball(0.2, [0, -0.62, 0.36], white, 1, { ...paint, stretch: [0.5, 1.15, 0.7] });
    a.box([0.26, 0.66, 0.1], [0, 0.32, 0.76], walnut, 0.04);
    a.tube([[0, -0.6, 0.3], [0, -0.42, 0.98]], 0.03, CHROME, 6);
    a.tube([[-0.32, -0.3, 1.02], [-0.12, -0.42, 0.98], [0.12, -0.42, 0.98], [0.32, -0.3, 1.02]], 0.022, CHROME, 6);
    for (const s of SIDES) a.ball(0.055, [s * 0.34, -0.29, 1.03], ink, 1, { stretch: [1.4, 1, 1] });
    a.ball(0.095, [0, -0.5, 0.94], cream, 1, { glow: true });
    a.box([0.12, 0.04, 0.06], [0, 0.9, 0.52], red, 0.01);
    a.box([0.34, 0.26, 0.24], [0, 0.78, 0.82], walnut, 0.03);
    a.tube([[0.02, 0.02, 0.22], [0.2, 0.1, 0.02]], 0.018, CHROME, 5);
  });
  return a;
}

function bikeShed(): Carver {
  const a = new Carver(94, 0.6);
  const [w, d] = [3.2, 1.5];
  a.mirrored(() => {
    for (let i = 0; i < 8; i += 1) a.box([0.19, 0.04, 2.1], [0.1 + i * 0.2, d / 2 - 0.03, 1.05], i % 3 ? oak : 0xcf9c60, 0.006);
    for (let i = 0; i < 4; i += 1) a.box([0.04, 0.19, 1.05], [w / 2 - 0.02, d / 2 - 0.15 - i * 0.2, 0.53], oak, 0.006);
    a.box([0.09, 0.09, 1.86], [w / 2 - 0.05, -d / 2 + 0.06, 0.93], walnut);
    for (let i = 0; i < 4; i += 1) a.box([0.04, 1.72, 0.03], [(i * w) / 6, 0, 2.06], 0x46669c, 0, { turn: [0.16, 0, 0] });
  });
  a.box([w + 0.3, 1.72, 0.05], [0, 0, 2.02], navy, 0, { turn: [0.16, 0, 0] });
  for (const [x, z] of [[-1.05, 0.2], [-0.55, 0.2], [-0.8, 0.5]] as const) a.at([x, 0.45, z], [Math.PI / 2, 0, 0], () => a.good("log", () => a.cylinder(0.17, 0.4, [0, 0, -0.2], walnut, 0, 9)));
  a.box([0.7, 0.4, 0.42], [0.95, 0.42, 0.21], sand, 0.02);
  a.box([0.74, 0.44, 0.05], [0.95, 0.42, 0.44], amber, 0.01);
  a.caster.box([w, d, 0.1], [0, 0, 2], 0);
  a.caster.box([w, 0.1, 2], [0, d / 2, 1], 0);
  return a;
}

function telescope(): Carver {
  const a = new Carver(95, 0.4);
  a.cylinder(0.24, 0.05, [0, 0, 0], navy, 0, 10);
  a.cylinder(0.055, 1.12, [0, 0, 0.05], navy, 0, 8);
  a.box([0.2, 0.16, 0.24], [0, 0.02, 0.98], amber, 0.02);
  a.box([0.05, 0.012, 0.09], [0, 0.105, 1], ink);
  for (const s of SIDES) a.box([0.03, 0.09, 0.26], [s * 0.15, 0, 1.26], navy);
  a.at([0, 0, 1.36], [Math.PI / 2, 0, 0], () => {
    a.lathe([[0, -0.36], [0.05, -0.36], [0.05, -0.26], [0.1, -0.2], [0.115, 0.1], [0.14, 0.2], [0.14, 0.42], [0.11, 0.42], [0.1, 0.36], [0, 0.36]], [0, 0, 0], CHROME, 12, { smooth: 40 });
  });
  return a;
}

function headstone(): Carver {
  const a = new Carver(96, 0.4);
  const outline = [[-0.27, 0], [0.27, 0], [0.27, 0.6], [0.2, 0.72], [0.1, 0.8], [0, 0.83], [-0.1, 0.8], [-0.2, 0.72], [-0.27, 0.6]] as const;
  a.box([0.68, 0.26, 0.1], [0, 0, 0.05], stone, 0.02);
  a.at([0, 0.06, 0.08], [Math.PI / 2, 0, 0], () => a.plate(outline, 0.12, [0, 0, 0], stone, 0.02));
  a.box([0.26, 0.02, 0.035], [0, -0.065, 0.62], MOSS);
  a.box([0.035, 0.02, 0.26], [0, -0.065, 0.58], MOSS);
  return a;
}

export const PAVEMENT_PROPS = {
  fruit_crates: fruitCrates,
  flower_buckets: flowerBuckets,
  moped,
  bike_shed: bikeShed,
  telescope,
  headstone,
} satisfies Record<string, () => Carver>;
