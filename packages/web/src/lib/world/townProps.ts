import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { mix, type Vec } from "./sculptor.ts";

const { cream, navy, ink, amber, orange, oak, walnut, sky, leaf, teal, red, lemon, stone, pink, sand, white, warm, mint } = PAINT;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const ROPE = { half: 3.2, high: 5, sag: 0.65 } as const;
const POSTERS = [
  [navy, lemon], [orange, cream], [teal, pink], [cream, red], [amber, navy], [mint, ink], [red, sand],
] as const;

export const ROPE_SPAN = ROPE.half * 2;

function cafeSet(): Carver {
  const a = new Carver(80, 0.6);
  a.cylinder(0.2, 0.03, [0, 0, 0], navy, 0, 10);
  a.cylinder(0.03, 0.7, [0, 0, 0.02], navy, 0, 6);
  a.cylinder(0.38, 0.035, [0, 0, 0.71], cream, 0.01, 16);
  for (const s of SIDES) {
    a.cylinder(0.045, 0.07, [s * 0.16, 0.06 * s, 0.745], s < 0 ? white : teal, 0, 8);
    a.at([s * 0.78, 0, 0], [0, 0, s * 0.18], () => {
      a.box([0.4, 0.4, 0.04], [0, 0, 0.45], oak, 0.01);
      for (const x of SIDES) for (const y of SIDES) a.tube([[x * 0.17, y * 0.17, 0.44], [x * 0.2, y * 0.2, 0]], 0.014, navy, 4);
      for (const y of SIDES) a.tube([[s * 0.17, y * 0.17, 0.44], [s * 0.24, y * 0.18, 0.88]], 0.014, navy, 4);
      for (const z of [0.66, 0.8]) a.box([0.025, 0.38, 0.07], [s * (0.13 + z * 0.12), 0, z], oak);
    });
  }
  return a;
}

function parasol(): Carver {
  const a = new Carver(81, 0.5);
  a.cylinder(0.26, 0.08, [0, 0, 0], stone, 0.02, 12);
  a.cylinder(0.028, 2.6, [0, 0, 0.06], oak, 0, 6);
  a.lathe([[1.42, 0], [1.4, 0.05], [0.7, 0.34], [0, 0.52]], [0, 0, 2.12], white, 8, { paint: true, smooth: 20 });
  for (let k = 0; k < 8; k += 1) {
    const t = ((k + 0.5) / 8) * TAU;
    a.box([1.06, 0.015, 0.16], [Math.cos(t) * 1.31, Math.sin(t) * 1.31, 2.06], k % 2 ? cream : white, 0, { turn: [0, 0, t + Math.PI / 2], paint: k % 2 === 0 });
  }
  a.ball(0.05, [0, 0, 2.68], amber, 1);
  a.caster.lathe([[1.42, 0], [0, 0.5]], [0, 0, 2.12], 0, 8);
  return a;
}

function posterColumn(): Carver {
  const a = new Carver(82, 0.8);
  const half = 0.6;
  const face = half * Math.cos(Math.PI / 8);
  a.cylinder(0.7, 0.22, [0, 0, 0], stone, 0.03, 8);
  a.cylinder(half, 2.2, [0, 0, 0.2], cream, 0, 8);
  a.lathe([[0.74, 0], [0.74, 0.12], [0.6, 0.2], [0.42, 0.42], [0.14, 0.58], [0.05, 0.8], [0, 0.82]], [0, 0, 2.38], navy, 16, { smooth: 40 });
  a.ball(0.07, [0, 0, 3.24], amber, 1);
  for (let k = 0; k < 8; k += 1) {
    const [paper, print] = POSTERS[k % POSTERS.length]!;
    a.at([0, 0, 0], [0, 0, ((k + 0.5) / 8) * TAU], () => {
      const y = -face - 0.006;
      const low = 0.62 + (k % 3) * 0.05;
      a.box([0.4, 0.012, 0.62], [0, y, low + 0.31], paper);
      a.cylinder(0.12, 0.012, [0, y - 0.004, low + 0.38], print, 0, 12, { turn: [Math.PI / 2, 0, 0] });
      a.box([0.28, 0.012, 0.045], [0, y - 0.008, low + 0.12], print);
      if (k % 2) return;
      a.box([0.38, 0.012, 0.52], [0, y, low + 0.98], print);
      for (const z of [0.86, 0.96, 1.12]) a.box([0.26, 0.012, z > 1 ? 0.12 : 0.03], [0, y - 0.008, low + z], paper);
    });
  }
  return a;
}

function pavementMenu(): Carver {
  const a = new Carver(83, 0.4);
  for (const s of SIDES) {
    a.at([0, s * 0.17, 0], [s * 0.2, 0, 0], () => {
      a.box([0.56, 0.035, 0.92], [0, 0, 0.47], walnut, 0.01);
      a.box([0.46, 0.012, 0.74], [0, s * 0.02, 0.5], ink);
      for (const [z, w] of [[0.76, 0.3], [0.62, 0.36], [0.53, 0.24], [0.44, 0.34], [0.35, 0.2]] as const) a.box([w, 0.008, z > 0.7 ? 0.05 : 0.02], [0, s * 0.028, z], z > 0.7 ? lemon : white);
    });
  }
  return a;
}

function ropeAt(x: number): number {
  return ROPE.high - ROPE.sag * (1 - (x / ROPE.half) ** 2);
}

function strung(seed: number, hang: (a: Carver, i: number, x: number, z: number) => void, count: number): Carver {
  const a = new Carver(seed, 0);
  const line = Array.from({ length: 13 }, (_, i): Vec => {
    const x = mix(-ROPE.half, ROPE.half, i / 12);
    return [x, 0, ropeAt(x)];
  });
  a.tube(line, 0.012, ink, 3);
  for (let i = 0; i < count; i += 1) {
    const x = mix(-ROPE.half, ROPE.half, (i + 0.5) / count);
    hang(a, i, x, ropeAt(x));
  }
  return a;
}

function bunting(): Carver {
  const colors = [red, cream, teal, lemon, navy];
  return strung(84, (a, i, x, z) => a.box([0.26, 0.012, 0.32], [x, 0, z - 0.17], colors[i % colors.length]!, 0, { turn: [Math.PI, 0, 0], taper: 0.04, sway: 0.25 }), 17);
}

function stringLights(): Carver {
  return strung(85, (a, _, x, z) => {
    a.cylinder(0.025, 0.05, [x, 0, z - 0.06], ink, 0, 5);
    a.ball(0.065, [x, 0, z - 0.12], warm, 1, { glow: true });
  }, 11);
}

function laundry(): Carver {
  const sheets = [[0.9, 1, white], [0.5, 0.62, sky], [0.46, 0.6, cream], [0.8, 0.72, pink], [0.3, 0.5, navy], [0.5, 0.62, lemon]] as const;
  return strung(86, (a, i, x, z) => {
    const [w, h, color] = sheets[i]!;
    a.box([w, 0.02, h], [x, 0, z - h / 2 - 0.02], color, 0, { sway: 0.2 });
    if (w === 0.5) for (const s of SIDES) a.box([0.2, 0.02, 0.17], [x + s * 0.32, 0, z - 0.13], color, 0, { sway: 0.2, turn: [0, s * 0.5, 0] });
    for (const s of SIDES) a.box([0.02, 0.04, 0.07], [x + s * w * 0.38, 0, z], oak);
  }, sheets.length);
}

function ivy(): Carver {
  const a = new Carver(87, 0.4);
  const greens = [leaf, 0x4f9a4c, 0x7fae4e] as const;
  for (let i = 0; i < 30; i += 1) {
    const rise = (i + 0.5) / 30;
    const [x, z] = [(a.random() - 0.5) * 2.4 * (1 - rise * 0.7) + Math.sin(rise * 5) * 0.25, 0.1 + rise * 2.7];
    const size = 0.3 - rise * 0.13 + a.random() * 0.07;
    a.ball(size, [x, 0, z], greens[i % greens.length]!, 1, { stretch: [1, 0.32, 1], rough: 0.3, sway: 0.08 });
    for (let k = 0; k < 2; k += 1) {
      const t = a.random() * TAU;
      a.leaf(0.17, 0.12, [x + Math.cos(t) * size * 0.9, -0.05, z + Math.sin(t) * size * 0.9], [-0.7, 0, (a.random() - 0.5) * 2], greens[(i + k) % greens.length]!, 0x3f7f42, 0.12);
    }
  }
  return a;
}

export const TOWN_PROPS: Record<string, () => Carver> = {
  cafe_set: cafeSet,
  parasol,
  poster_column: posterColumn,
  pavement_menu: pavementMenu,
  bunting,
  string_lights: stringLights,
  laundry,
  ivy,
};
