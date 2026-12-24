import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { LIT, SIDES } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";

const INK = 0x1c1a20;
const NOSE = 0xe79a94;
const INNER = 0xf0b8a8;
const CREAM = 0xfaf1e2;
const TOE = 0xf0b9a6;

function eyes(a: Carver, size: number, [x, y, z]: Vec, color = INK): void {
  for (const side of SIDES) {
    a.ball(size, [side * x, y, z], color, 2, { stretch: [0.6, 1, 1.05], turn: [0, 0, side * -0.35] });
    a.ball(size * 0.3, [side * (x + size * 0.48), y - size * 0.55, z + size * 0.45], 0xffffff, 1, LIT);
  }
}

function pigHead(coat: number, isPainted: boolean): Carver {
  const a = new Carver(4102, 0.04);
  a.ball(0.066, [0, -0.028, 0.004], coat, 3, { stretch: [0.92, 1.22, 0.94], paint: isPainted });
  a.ball(0.044, [0, -0.078, -0.014], CREAM, 2, { stretch: [0.94, 0.86, 0.84] });
  a.ball(0.03, [0, -0.06, 0.042], CREAM, 2, { stretch: [0.55, 1.5, 0.5], turn: [0.5, 0, 0] });
  a.ball(0.0115, [0, -0.114, -0.004], NOSE, 1, { stretch: [1.25, 0.6, 0.8] });
  for (const side of SIDES) {
    a.ball(0.03, [side * 0.055, 0.008, 0.036], INNER, 2, { stretch: [0.9, 0.3, 0.75], turn: [0.5, side * 0.75, side * 0.5] });
    a.ball(0.0075, [side * 0.0085, -0.112, -0.022], CREAM, 1);
  }
  eyes(a, 0.0135, [0.052, -0.052, 0.012]);
  return a;
}

function pigCoat(a: Carver, rough = 0): void {
  a.ball(0.092, [0, -0.045, 0.004], 0xffffff, 3, { stretch: [0.94, 1.02, 0.96], paint: true, rough });
  a.ball(0.1, [0, 0.05, 0], 0xffffff, 3, { stretch: [0.95, 1.1, 0.95], paint: true, rough });
  a.ball(0.086, [0, 0, -0.028], CREAM, 2, { stretch: [0.9, 1.5, 0.74] });
}

function lock(a: Carver, from: Vec, side: number, drop: number, lean: number, color: number, thick: number): void {
  const [x, y, z] = from;
  a.tube([[x, y, z], [x + side * drop * 0.55, y + lean * 0.4, z - drop * 0.34], [x + side * drop * 0.72, y + lean, z - drop]], thick, color, 5, { smooth: 80 });
}

function longHair(isGroomed: boolean): Carver {
  const a = new Carver(4104, 0.05);
  pigCoat(a, isGroomed ? 0 : 0.06);
  const tones = [0xe9b777, 0xf4d6a4, 0xd89c58] as const;
  for (let row = 0; row < 9; row += 1) {
    const y = -0.11 + row * 0.031;
    for (const side of SIDES) {
      const lean = isGroomed ? 0.012 : (a.random() - 0.3) * 0.09;
      const drop = isGroomed ? 0.152 : 0.09 + a.random() * 0.075;
      lock(a, [side * 0.012, y, 0.088 + (isGroomed ? 0 : a.random() * 0.022)], side, drop, lean, tones[(row + (side > 0 ? 1 : 0)) % 3]!, isGroomed ? 0.0185 : 0.013);
      if (!isGroomed) a.tube([[side * 0.05, y, 0.07], [side * (0.08 + a.random() * 0.05), y + (a.random() - 0.5) * 0.08, 0.1 + a.random() * 0.05]], 0.0075, tones[(row + 2) % 3]!, 4);
    }
  }
  return a;
}

function feet(seed: number, size: number, apart: number, long: number, color: number): Carver {
  const a = new Carver(seed, 0.02);
  for (const side of SIDES) a.ball(size, [side * apart, -size * (long - 1) * 0.7, -size * 0.75], color, 2, { stretch: [0.85, long, 0.75] });
  return a;
}

const lop = (side: number): readonly [Vec, Vec] => [[side * 0.066, 0.002, -0.042], [0.1, side * 0.22, side * -0.18]];
const upright = (side: number): readonly [Vec, Vec] => [[side * 0.026, 0.018, 0.074], [-0.24, side * 0.17, 0]];

function ears(seed: number, stand: (side: number) => readonly [Vec, Vec]): Carver {
  const a = new Carver(seed, 0.04);
  for (const side of SIDES) {
    const [at, turn] = stand(side);
    a.at(at, turn, () => {
      a.ball(0.078, [0, 0, 0], 0xffffff, 2, { stretch: [0.36, 0.17, 1.12], paint: true });
      a.ball(0.068, [0, -0.008, -0.002], INNER, 2, { stretch: [0.24, 0.12, 1.06] });
    });
  }
  return a;
}

export const FURRY = {
  pig: () => {
    const a = new Carver(4101, 0.05);
    pigCoat(a);
    a.ball(0.06, [0.035, 0.025, 0.058], CREAM, 2, { stretch: [0.95, 0.9, 0.66] });
    a.ball(0.05, [-0.05, 0.1, 0.03], blend(CREAM, 0x6a4a3a, 0.75), 2, { stretch: [0.85, 0.9, 0.9] });
    return a;
  },
  pig_scruffy: () => longHair(false),
  pig_groomed: () => longHair(true),
  pig_head: () => pigHead(0xffffff, true),
  pig_bow: () => {
    const a = new Carver(4105, 0.02);
    for (const side of SIDES) a.ball(0.026, [side * 0.024, -0.005, 0.062], 0xd9536a, 2, { stretch: [1, 0.45, 0.72], turn: [0, side * -0.35, 0] });
    a.ball(0.011, [0, -0.01, 0.062], 0xb83a54, 1);
    return a;
  },
  pig_feet: () => feet(4103, 0.02, 0.048, 1.5, TOE),
  rabbit: () => {
    const a = new Carver(4111, 0.06);
    a.ball(0.105, [0, 0.015, 0.03], 0xffffff, 3, { stretch: [0.94, 1.12, 1.02], paint: true });
    a.ball(0.082, [0, -0.095, 0.05], 0xffffff, 3, { stretch: [0.92, 1.18, 1.02], turn: [-0.45, 0, 0], paint: true });
    a.ball(0.06, [0, -0.15, 0.028], CREAM, 2, { stretch: [0.95, 0.72, 1.1] });
    for (const side of SIDES) a.ball(0.072, [side * 0.07, 0.035, -0.006], 0xffffff, 2, { stretch: [0.52, 1.12, 0.95], paint: true });
    a.ball(0.04, [0, 0.135, 0.022], CREAM, 2, { rough: 0.1 });
    return a;
  },
  rabbit_head: () => {
    const a = new Carver(4112, 0.04);
    a.ball(0.066, [0, -0.02, 0.022], 0xffffff, 3, { stretch: [0.9, 1.18, 1], paint: true });
    a.ball(0.036, [0, -0.074, 0.002], CREAM, 2, { stretch: [1.08, 0.82, 0.86] });
    a.ball(0.009, [0, -0.106, 0.014], NOSE, 1, { stretch: [1.3, 0.6, 0.8] });
    for (const side of SIDES) for (const tilt of [-0.12, 0.1]) a.tube([[side * 0.02, -0.096, 0], [side * 0.075, -0.1, 0.004 + tilt * 0.1]], 0.0011, 0xffffff, 3);
    eyes(a, 0.0145, [0.053, -0.038, 0.036]);
    return a;
  },
  rabbit_ears: () => ears(4113, upright),
  rabbit_lops: () => ears(4114, lop),
  rabbit_fore: () => {
    const a = new Carver(4115, 0.03);
    for (const side of SIDES) {
      a.tube([[side * 0.034, 0.004, 0], [side * 0.034, -0.012, -0.045], [side * 0.034, -0.018, -0.074]], 0.0175, 0xffffff, 8, { smooth: 80, paint: true });
      a.ball(0.0205, [side * 0.034, -0.03, -0.076], CREAM, 2, { stretch: [0.9, 1.25, 0.68] });
    }
    return a;
  },
  rabbit_hind: () => feet(4116, 0.026, 0.075, 2.4, CREAM),
  hamster: () => {
    const a = new Carver(4121, 0.03);
    a.ball(0.055, [0, 0.004, 0], 0xe8a45c, 3, { stretch: [0.94, 1.16, 0.92] });
    a.ball(0.046, [0, -0.006, -0.012], CREAM, 2, { stretch: [0.94, 1.18, 0.84] });
    a.ball(0.0075, [0, 0.066, -0.008], INNER, 1);
    return a;
  },
  hamster_head: () => {
    const a = new Carver(4122, 0.02);
    a.ball(0.042, [0, -0.012, 0], 0xe8a45c, 3, { stretch: [1, 1, 0.94] });
    for (const side of SIDES) {
      a.ball(0.025, [side * 0.022, -0.03, -0.014], CREAM, 2, { stretch: [1.1, 0.95, 0.85] });
      a.ball(0.0165, [side * 0.031, 0.006, 0.034], INNER, 2, { stretch: [0.95, 0.4, 1], turn: [0, side * 0.35, side * -0.3] });
    }
    a.ball(0.0062, [0, -0.0545, -0.003], NOSE, 1);
    eyes(a, 0.0098, [0.026, -0.036, 0.01]);
    return a;
  },
  hamster_feet: () => {
    const a = new Carver(4123, 0.01);
    for (const side of SIDES) for (const out of [-0.036, 0.034]) a.ball(0.0115, [side * 0.028, out, -0.008], TOE, 1, { stretch: [0.9, 1.5, 0.7] });
    return a;
  },
  tortoise: () => {
    const a = new Carver(4131, 0.08);
    a.lathe([[0.15, 0], [0.153, 0.018], [0.136, 0.06], [0.102, 0.096], [0.052, 0.118], [0, 0.124]], [0, 0, -0.026], 0x8a7340, 14, { stretch: [0.86, 1.08, 1], smooth: 30 });
    a.lathe([[0.158, 0], [0.162, 0.012], [0.15, 0.024]], [0, 0, -0.028], 0xc7a75c, 14, { stretch: [0.86, 1.08, 1] });
    const scute = (x: number, y: number, z: number, size: number, turn: Vec) => {
      a.cylinder(size, 0.01, [x, y, z], 0x6b5730, 0.004, 6, { turn });
      a.cylinder(size * 0.55, 0.013, [x, y, z], 0xc7a75c, 0.003, 6, { turn });
    };
    scute(0, 0, 0.093, 0.045, [0, 0, 0]);
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      scute(Math.sin(angle) * 0.082, -Math.cos(angle) * 0.102, 0.058, 0.038, [Math.cos(angle) * 0.72, Math.sin(angle) * 0.72, 0]);
    }
    a.ball(0.13, [0, 0, -0.026], 0xd8c284, 2, { stretch: [0.92, 1.14, 0.18] });
    a.ball(0.02, [0, 0.165, -0.032], 0x7d8a4e, 1, { stretch: [0.6, 1.3, 0.6] });
    return a;
  },
  tortoise_head: () => {
    const a = new Carver(4132, 0.03);
    a.tube([[0, 0.05, -0.012], [0, 0, 0], [0, -0.03, 0.018]], 0.025, 0x7d8a4e, 9, { smooth: 80 });
    a.ball(0.035, [0, -0.05, 0.026], 0x8d9a5a, 3, { stretch: [0.94, 1.2, 0.86] });
    a.ball(0.02, [0, -0.082, 0.014], 0xa9b06c, 1, { stretch: [1.05, 0.6, 0.6] });
    eyes(a, 0.0072, [0.027, -0.062, 0.036]);
    return a;
  },
  tortoise_feet: () => {
    const a = new Carver(4133, 0.03);
    for (const side of SIDES) {
      a.ball(0.034, [side * 0.1, 0, -0.022], 0x7d8a4e, 2, { stretch: [0.95, 1, 1.05] });
      for (const toe of [-0.014, 0, 0.014]) a.ball(0.0062, [side * 0.1 + toe, -0.03, -0.048], 0xe6dcb4, 1);
    }
    return a;
  },
  moss: () => {
    const a = new Carver(4141, 0.08);
    a.ball(0.125, [0, 0, 0], 0x5e8a4a, 3, { stretch: [1, 0.96, 0.98], rough: 0.08 });
    for (let i = 0; i < 46; i += 1) {
      const [turn, high] = [i * 2.4, 1 - (i / 46) * 1.75];
      const wide = Math.sqrt(1 - Math.min(1, high * high));
      const at: Vec = [Math.sin(turn) * wide * 0.118, Math.cos(turn) * wide * 0.114, high * 0.116];
      if (at[1] < -0.075 && high > -0.3 && high < 0.6) continue;
      a.ball(0.022 + a.random() * 0.018, at, blend(0x4d7a3e, 0x9bbf5c, a.random()), 1, { rough: 0.2 });
    }
    a.ball(0.058, [0, -0.088, -0.012], 0xd8cda0, 2, { stretch: [1.2, 0.62, 0.95] });
    a.ball(0.0085, [0, -0.127, 0.006], 0x3c3226, 1, { stretch: [1.3, 0.6, 0.8] });
    for (const [x, y, high] of [[0.05, 0.03, 0.112], [0.025, 0.055, 0.1], [-0.055, 0.045, 0.095]] as const) {
      a.cylinder(0.005, 0.034, [x, y, high], 0xf2ead0, 0, 6);
      a.lathe([[0.019, 0], [0.016, 0.01], [0.007, 0.017], [0, 0.018]], [x, y, high + 0.028], 0x7fe6cf, 9, { smooth: 60, glow: true });
    }
    return a;
  },
  moss_eyes: () => {
    const a = new Carver(4142, 0);
    for (const side of SIDES) {
      a.ball(0.0245, [side * 0.042, 0, 0], 0xffd66b, 2, { stretch: [0.9, 0.5, 1.12], glow: true });
      a.ball(0.0125, [side * 0.042, -0.0085, 0], INK, 2, { stretch: [0.5, 0.42, 1.35] });
      a.ball(0.0042, [side * 0.042 + 0.006, -0.0135, 0.009], 0xffffff, 1, LIT);
    }
    return a;
  },
  moss_ears: () => {
    const a = new Carver(4143, 0.03);
    for (const side of SIDES) {
      a.at([side * 0.062, 0, 0], [0.35, side * 0.65, 0], () => {
        a.ball(0.055, [0, 0, 0.04], 0x7fae52, 2, { stretch: [0.5, 0.16, 1.2] });
        a.tube([[0, -0.006, -0.01], [0, -0.012, 0.095]], 0.003, 0xc5dc8a, 4);
      });
    }
    return a;
  },
  moss_feet: () => {
    const a = new Carver(4144, 0.02);
    for (const side of SIDES) {
      a.ball(0.026, [side * 0.052, -0.012, -0.012], 0x6b5a3a, 2, { stretch: [1, 1.15, 0.85] });
      for (const toe of [-0.5, 0, 0.5]) a.ball(0.0115, [side * 0.052 + Math.sin(toe) * 0.036, -0.012 - Math.cos(toe) * 0.036, -0.022], 0x6b5a3a, 1, { stretch: [0.8, 1.4, 0.8], turn: [0, 0, toe] });
    }
    return a;
  },
} satisfies Recipes;
