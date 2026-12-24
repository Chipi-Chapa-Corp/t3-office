import type { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LEAVES, SIDES, STEEL, TAU, turned, UP, WALNUT } from "../shopJoinery.ts";
import { wire } from "./knifeSwitch.ts";

const CARTON = 0xc49a68;
const TAPE = 0xdcc08e;
const INK = 0x3a3430;
const PLASTIC = 0x2e3238;
const KEYCAP = 0xe4e0d4;
const TERRACOTTA = 0xc8794f;
const SHADOW = 0x000000;

export interface Story {
  readonly word: string;
  readonly was?: string;
  readonly crushed?: number;
  readonly isGnawed?: true;
  readonly isSealed?: true;
}

function crushedCorner(w: number, x0: number, y0: number, y1: number, crushed: number): [number, number][] {
  const front = crushed > 0 ? [[w / 2 - crushed, y0], [w / 2 - crushed * 0.72, y0 + crushed * 0.5], [w / 2 - crushed * 0.3, y0 + crushed * 0.45], [w / 2, y0 + crushed * 0.95]] as [number, number][] : [[w / 2, y0]] as [number, number][];
  return [[x0, y0], ...front, [w / 2, y1], [x0, y1]];
}

export function carton(a: Carver, [w, d, h]: Vec, at: Vec, turn: number, { word, was, crushed = 0, isGnawed, isSealed }: Story, color = CARTON): void {
  const [front, dark, edge, marker] = [-d / 2, blend(color, SHADOW, 0.5), blend(color, 0xffffff, 0.2), 0.0021];
  a.at(at, [0, 0, turn], () => {
    a.plate(crushedCorner(w, -w / 2, front, d / 2, crushed), h - 0.005, [0, 0, 0], color, 0.004, { foot: blend(color, SHADOW, 0.16) });
    a.plate(crushedCorner(w - 0.004, 0.002, front + 0.002, d / 2 - 0.002, crushed), 0.005, [0, 0, h - 0.005], edge, 0.001, isSealed ? {} : { turn: [0, -0.03, 0] });
    a.box([w / 2 - 0.004, d - 0.004, 0.005], [-w / 4, 0, h - 0.0025 + (isSealed ? 0 : 0.004)], edge, 0.001, isSealed ? {} : { turn: [0, 0.045, 0] });
    a.closeUp(() => {
      for (const side of SIDES) {
        a.at([side * (w / 2 + 0.0006), 0.01, h * 0.74], [0, side * UP, 0], () => a.plate(Array.from({ length: 14 }, (_, i): [number, number] => { const t = (i / 14) * TAU; return [Math.cos(t) * 0.013, Math.sin(t) * 0.017 + Math.sign(Math.sin(t)) * 0.024]; }), 0.001, [0, 0, 0], dark));
      }
      if (isSealed) a.box([0.05, d + 0.002, 0.0014], [0.002, 0, h + 0.002], TAPE);
      const [end, torn] = [h * 0.24, isSealed ? 0 : 0.1];
      a.at([0.002, front - 0.0012, h + 0.002], [0, torn, 0], () => {
        a.box([0.05, 0.0014, end], [0, 0, -end / 2], TAPE);
        for (let i = 0; i < 8; i += 1) a.box([0.0063, 0.0014, 0.004 + (i % 2) * 0.005], [-0.0219 + i * 0.00625, 0, -end - 0.002 - (i % 2) * 0.0025], TAPE);
        for (const x of SIDES) a.box([0.0014, 0.002, end], [x * 0.0243, -0.0004, -end / 2], blend(TAPE, SHADOW, 0.16));
      });
      const size = Math.min(0.052, (w * 0.62) / (word.length * 0.78));
      a.write(word, size, [-w * 0.06, front - 0.001, h * (was ? 0.32 : 0.46)], INK, [0, -0.05, 0], marker);
      if (was) {
        a.write(was, size * 0.8, [-w * 0.05, front - 0.001, h * 0.59], INK, [0, 0.03, 0], marker);
        for (const lean of [0.04, -0.07]) a.box([was.length * size * 0.7, 0.002, 0.005], [-w * 0.05, front - 0.0024, h * 0.59], 0xa8433a, 0, { turn: [0, lean, 0] });
      }
      for (const x of [0.33, 0.41]) {
        a.box([0.006, 0.0012, 0.034], [w * x - crushed * 1.4, front - 0.0008, h * 0.2], INK);
        for (const side of SIDES) a.box([0.005, 0.0012, 0.018], [w * x - crushed * 1.4 + side * 0.0055, front - 0.0008, h * 0.2 + 0.013], INK, 0, { turn: [0, side * -0.75, 0] });
      }
      if (isGnawed) {
        const hole = Array.from({ length: 15 }, (_, i): [number, number] => { const t = (i / 14) * Math.PI; return [Math.cos(t) * (0.031 + (i % 2) * 0.0035), Math.sin(t) * (0.043 + (i % 2) * 0.004)]; });
        a.plate(hole.map(([x, y]) => [x * 1.14, y * 1.1]), 0.001, [-w * 0.34, front + 0.0004, 0.002], edge, 0, { turn: [UP, 0, 0] });
        a.plate(hole, 0.0018, [-w * 0.34, front + 0.0002, 0.002], 0x1d1512, 0, { turn: [UP, 0, 0] });
        for (const side of SIDES) a.ball(0.0032, [-w * 0.34 + side * 0.0075, front - 0.0022, 0.023], 0xf6e9b8, 1);
        for (let i = 0; i < 6; i += 1) a.box([0.007, 0.005, 0.002], [-w * 0.34 + (a.random() - 0.4) * 0.09, front - 0.012 - a.random() * 0.02, 0.0015], edge, 0, { turn: [0, 0, a.random() * 3] });
      }
    }, () => a.box([0.05, 0.0014, h * 0.24], [0.002, front - 0.0012, h * 0.88], TAPE));
  });
}

export function sewingTin(a: Carver, at: Vec): void {
  const [blue, pale] = [0x35507a, 0xe9e2d0];
  a.at(at, [0, 0, 0.25], () => {
    turned(a, [[0.104, 0], [0.108, 0.003], [0.108, 0.062]], [0, 0, 0], blue, 28);
    turned(a, [[0.1095, 0.012], [0.1095, 0.05]], [0, 0, 0], pale, 28);
    turned(a, [[0.1085, 0.058], [0.1125, 0.059], [0.1125, 0.081], [0.108, 0.0855], [0.1, 0.0865], [0.097, 0.0845], [0.086, 0.0845], [0.082, 0.0865], [0, 0.088]], [0, 0, 0], blue, 28, { smooth: 40 });
    a.closeUp(() => {
      for (let i = 0; i < 18; i += 1) a.at([0, 0, 0.031], [0, 0, (i / 18) * TAU], () => a.box([0.013, 0.001, 0.013], [0, -0.1098, 0], i % 2 ? blue : 0xb8443f, 0, { turn: [0, UP / 2, 0] }));
      turned(a, [[0.074, 0.0868], [0.072, 0.0882], [0.068, 0.0882], [0.066, 0.0874]], [0, 0, 0], BRASS, 24);
      a.at([0, 0, 0.034], [0, 0, 0.1], () => {
        a.box([0.09, 0.002, 0.036], [0, -0.1115, 0], TAPE, 0, { turn: [0, 0.05, 0] });
        a.write("BUTTONS", 0.014, [0, -0.1132, 0], INK, [0, 0.05, 0], 0.0011);
      });
      wire(a, [[0.06, -0.09, 0.0855], [0.075, -0.108, 0.082], [0.07, -0.116, 0.05], [0.086, -0.118, 0.018], [0.075, -0.135, 0.002], [0.05, -0.15, 0.002]], 0.0013, 0xc8463c);
    });
  });
}

export function paintTin(a: Carver, at: Vec, size: number, paint: number, turn: number): void {
  const [r, h] = [0.1 * size, 0.2 * size];
  a.at(at, [0, 0, turn], () => {
    turned(a, [[r * 0.96, 0], [r * 1.03, 0.002], [r * 1.03, 0.007], [r, 0.01], [r, h - 0.011], [r * 1.035, h - 0.008], [r * 1.035, h - 0.001], [r * 0.93, h], [r * 0.92, h - 0.008], [r * 0.8, h - 0.008], [r * 0.79, h - 0.003], [0, h - 0.003]], [0, 0, 0], STEEL, 18, { smooth: 50 });
    turned(a, [[r * 1.012, h * 0.17], [r * 1.012, h * 0.78]], [0, 0, 0], CREAM, 18);
    turned(a, [[r * 1.02, h * 0.3], [r * 1.02, h * 0.56]], [0, 0, 0], paint, 18);
    a.closeUp(() => {
      for (const [angle, wide, long] of [[-1.75, 0.011, 0.3], [-1.6, 0.008, 0.52], [-1.42, 0.012, 0.2]] as const) {
        const foot = h - h * long;
        a.tube([[Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.9, h + 0.001], [Math.cos(angle) * r * 1.04, Math.sin(angle) * r * 1.04, h - 0.004], [Math.cos(angle) * r * 1.03, Math.sin(angle) * r * 1.03, foot]], wide * size * 0.5, paint, 5);
        a.ball(wide * size * 0.68, [Math.cos(angle) * r * 1.03, Math.sin(angle) * r * 1.03, foot], paint, 1);
      }
      for (const side of SIDES) turned(a, [[0.011, 0], [0.011, 0.004], [0.004, 0.007], [0, 0.007]], [side * r, 0, h * 0.84], STEEL, 10, { turn: [0, side * UP, 0] });
      a.tube(Array.from({ length: 11 }, (_, i): Vec => { const t = (i / 10) * Math.PI; return [Math.cos(t) * (r + 0.006), -Math.sin(t) * (r + 0.007), h * 0.84 - Math.sin(t) * h * 0.52]; }), 0.0022, STEEL, 4);
    });
  });
}

export function monitor(a: Carver, at: Vec, turn: number, note: string): void {
  a.at(at, [0, 0, turn], () => {
    a.box([0.21, 0.16, 0.012], [0, 0.012, 0.006], PLASTIC, 0.005);
    a.box([0.05, 0.03, 0.17], [0, 0.034, 0.09], PLASTIC, 0.01);
    a.at([0, 0, 0.255], [0.06, 0, 0], () => {
      a.box([0.47, 0.022, 0.295], [0, 0, 0], PLASTIC, 0.008);
      a.box([0.34, 0.03, 0.2], [0, 0.022, -0.005], blend(PLASTIC, 0xffffff, 0.08), 0.014);
      a.box([0.436, 0.002, 0.25], [0, -0.0112, 0.011], 0x141a22);
      a.closeUp(() => {
        a.box([0.436, 0.001, 0.05], [0, -0.0124, 0.09], 0x39495a, 0, { turn: [0, 0.32, 0] });
        for (let i = 0; i < 4; i += 1) a.box([0.012, 0.004, 0.005], [0.14 + i * 0.018, -0.0118, -0.133], 0x596069, 0.001);
        a.box([0.09, 0.0012, 0.07], [-0.135, -0.0136, 0.064], 0xf2d765, 0, { turn: [0, -0.09, 0] });
        for (const [i, word] of note.split(" ").entries()) a.write(word, 0.018, [-0.135, -0.0148, 0.074 - i * 0.024], INK, [0, -0.09, 0], 0.0012);
      });
    });
  });
}

export function binder(a: Carver, at: Vec, color: number, lean: number, print: string): void {
  a.at(at, [0, lean, 0], () => {
    a.box([0.066, 0.004, 0.31], [0, -0.139, 0.155], color, 0.0015);
    for (const side of SIDES) a.box([0.004, 0.28, 0.31], [side * 0.031, 0, 0.155], color, 0.0015);
    a.box([0.05, 0.262, 0.29], [0, 0.004, 0.152], 0xf1ecdd);
    a.closeUp(() => {
      for (const x of [-0.014, 0.004, 0.017]) a.box([0.001, 0.263, 0.291], [x, 0.004, 0.1525], 0xcfc8b6);
      a.box([0.042, 0.0015, 0.12], [0, -0.1415, 0.2], CREAM);
      a.write(print, 0.02, [0, -0.1425, 0.2], INK, [0, UP, 0], 0.0011);
      a.ring(0.011, 0.0028, [0, -0.141, 0.062], STEEL, 14, 5, [UP, 0, 0]);
      turned(a, [[0.0085, 0], [0.0085, 0.001], [0, 0.001]], [0, -0.141, 0.062], blend(color, SHADOW, 0.7), 12, { turn: [UP, 0, 0] });
    });
  });
}

export function keyboard(a: Carver, at: Vec, turn: number, isBuried = false): void {
  a.at(at, [0, 0, turn], () => {
    a.box([0.43, 0.145, 0.02], [0, 0, 0.012], blend(KEYCAP, SHADOW, 0.12), 0.006);
    a.box([0.405, 0.122, 0.002], [0, 0, 0.0225], PLASTIC);
    if (isBuried) return;
    a.closeUp(() => {
      for (let row = 0; row < 5; row += 1) {
        const [y, keys] = [0.047 - row * 0.0235, row === 4 ? [0.03, 0.03, 0.16, 0.03, 0.03] : Array.from({ length: 13 }, () => 0.0195)];
        const gap = (0.386 - keys.reduce((sum, key) => sum + key, 0)) / (keys.length - 1);
        let from = -0.193;
        for (const key of keys) {
          a.box([key, 0.019, 0.009], [from + key / 2, y, 0.027], row === 0 && from < -0.19 ? 0xc8463c : KEYCAP, 0, { taper: 0.82 });
          from += key + gap;
        }
      }
      wire(a, [[0.12, 0.07, 0.012], [0.13, 0.1, 0.012], [0.02, 0.112, 0.01], [-0.1, 0.1, 0.012], [-0.03, 0.09, 0.014]], 0.0032, PLASTIC);
    }, () => a.box([0.39, 0.115, 0.007], [0, 0, 0.026], KEYCAP));
  });
}

export function pottedPlant(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0], () => {
    turned(a, [[0.068, 0], [0.098, 0.14], [0.112, 0.142], [0.117, 0.186], [0.113, 0.19], [0.103, 0.188], [0.099, 0.165], [0, 0.17]], [0, 0, 0], TERRACOTTA, 24, { smooth: 40, foot: blend(TERRACOTTA, SHADOW, 0.2) });
    turned(a, [[0.101, 0.166], [0.06, 0.176], [0, 0.178]], [0, 0, 0], 0x4a3528, 16);
    for (let i = 0; i < 13; i += 1) a.leaf(0.2 + (i % 3) * 0.04, 0.06, [Math.cos(i * 2.4) * 0.02, Math.sin(i * 2.4) * 0.02, 0.17], [0.28 + (i / 13) * 0.95, 0, i * 2.4], any(a, LEAVES), blend(LEAVES[1], 0xffffff, 0.12), 0);
    a.closeUp(() => {
      a.box([0.034, 0.002, 0.07], [0.05, -0.05, 0.2], CREAM, 0, { turn: [0.15, 0.1, 0] });
    });
  });
}

export function toolbox(a: Carver, at: Vec, turn: number, color: number): void {
  const [dark, light] = [blend(color, SHADOW, 0.3), blend(color, 0xffffff, 0.12)];
  a.at(at, [0, 0, turn], () => {
    a.box([0.46, 0.22, 0.135], [0, 0, 0.0675], color, 0.008, { foot: dark });
    a.box([0.452, 0.212, 0.006], [0, 0, 0.137], dark);
    a.box([0.468, 0.228, 0.05], [0, 0, 0.165], light, 0.012);
    a.box([0.3, 0.1, 0.012], [0, 0, 0.194], color, 0.005);
    for (const side of SIDES) {
      a.box([0.036, 0.005, 0.05], [side * 0.14, -0.1145, 0.142], STEEL, 0.002);
      a.ring(0.011, 0.0025, [side * 0.14, -0.118, 0.128], STEEL, 10, 5, [UP, 0, 0]);
      a.box([0.018, 0.026, 0.05], [side * 0.105, 0, 0.215], STEEL, 0.004);
      for (const y of SIDES) turned(a, [[0.016, 0], [0.016, 0.004], [0, 0.007]], [side * 0.19, y * 0.075, 0.189], STEEL, 10);
    }
    a.at([-0.13, 0, 0.243], [0, UP, 0], () => turned(a, [[0, 0], [0.012, 0], [0.012, 0.02], [0.016, 0.04], [0.0165, 0.13], [0.0165, 0.22], [0.012, 0.24], [0.012, 0.26], [0, 0.26]], [0, 0, 0], PLASTIC, 14));
    a.closeUp(() => {
      a.box([0.09, 0.0015, 0.04], [0, -0.1108, 0.075], CREAM);
      a.write("MOLE", 0.018, [0, -0.1122, 0.075], INK, [0, 0, 0], 0.0011);
    });
  });
}

export function bucket(a: Carver, at: Vec): void {
  const color = 0x4a78a0;
  a.at(at, [0, 0, 0.3], () => {
    turned(a, [[0.105, 0], [0.112, 0.004], [0.146, 0.238], [0.156, 0.24], [0.158, 0.254], [0.152, 0.258], [0.142, 0.254], [0.118, 0.06], [0, 0.058]], [0, 0, 0], color, 28, { smooth: 40, foot: blend(color, SHADOW, 0.2) });
    a.tube(Array.from({ length: 13 }, (_, i): Vec => { const t = (i / 12) * Math.PI; return [Math.cos(t) * 0.158, -Math.sin(t) * 0.156, 0.236 - Math.sin(t) * 0.07]; }), 0.003, STEEL, 5);
    turned(a, [[0, 0], [0.01, 0], [0.012, 0.012], [0.012, 0.078], [0.01, 0.09], [0, 0.09]], [-0.045, -0.156, 0.166], CREAM, 10, { turn: [0, UP, 0] });
    a.at([0.03, 0.02, 0.2], [0.34, 0.5, 0], () => {
      a.box([0.02, 0.012, 0.17], [0, 0, 0.075], 0xc99a5a, 0.005);
      a.box([0.056, 0.016, 0.034], [0, 0, -0.02], STEEL, 0.003);
      a.box([0.054, 0.013, 0.05], [0, 0, -0.058], 0x3d3128, 0.002);
    });
    a.ball(0.075, [-0.05, 0.03, 0.238], 0xe5dccb, 2, { rough: 0.3, stretch: [1.1, 0.8, 0.5] });
  });
}

export function coil(a: Carver, at: Vec, color: number): void {
  a.at(at, [0, 0, 0.5], () => {
    const path = Array.from({ length: 64 }, (_, i): Vec => { const t = (i / 20) * TAU; return [Math.cos(t) * (0.118 + (i % 5) * 0.0022), Math.sin(t) * (0.118 + (i % 7) * 0.0015), 0.011 + i * 0.0011]; });
    a.tube([...path, [0.15, 0.05, 0.075], [0.165, 0.1, 0.03]], 0.0105, color, 6);
    for (const turn of [0.4, 2.6]) a.at([Math.cos(turn) * 0.12, Math.sin(turn) * 0.12, 0.05], [UP, 0, turn], () => a.ring(0.047, 0.004, [0, 0, 0], CREAM, 14, 5));
    a.at([0.165, 0.1, 0.03], [0, 0, 0.35], () => {
      a.box([0.036, 0.05, 0.03], [0, 0.022, -0.008], PLASTIC, 0.008);
      for (const side of SIDES) a.cylinder(0.003, 0.022, [side * 0.01, 0.045, -0.008], BRASS, 0, 6, { turn: [-UP, 0, 0] });
    });
  });
}

export function roll(a: Carver, at: Vec, radius: number, length: number, color: number): void {
  a.at(at, [0, UP, 0], () => {
    turned(a, [[radius * 0.3, 0.02], [radius * 0.32, 0], [radius, 0], [radius, length], [radius * 0.32, length], [radius * 0.3, length - 0.02]], [0, 0, 0], color, 18, { smooth: 35 });
    for (const share of [0.55, 0.8]) a.ring(radius * share, 0.0009, [0, 0, length + 0.0006], blend(color, SHADOW, 0.4), 14, 3);
    turned(a, [[radius * 1.03, length * 0.46], [radius * 1.03, length * 0.54]], [0, 0, 0], 0xc8463c, 18);
    a.box([radius * 1.1, 0.003, length], [radius * 0.5, -radius * 0.99, length / 2], blend(color, 0xffffff, 0.15));
  });
}

const CRATE = { w: 0.42, d: 0.32, h: 0.27, wall: 0.014 } as const;
const CELLS = [4, 3] as const;

export function crate(a: Carver, at: Vec, turn: number, color: number, isBuried = false): void {
  const { w, d, h, wall } = CRATE;
  const [dark, rim] = [blend(color, SHADOW, 0.28), blend(color, 0xffffff, 0.12)];
  a.at(at, [0, 0, turn], () => {
    a.box([w, d, 0.014], [0, 0, 0.008], dark, 0.003);
    for (const side of SIDES) {
      const [y, x] = [side * (d / 2 - wall / 2), side * (w / 2 - wall / 2)];
      a.box([w, wall, 0.15], [0, y, 0.085], color, 0.003);
      a.box([w + 0.012, wall + 0.008, 0.032], [0, y, h - 0.016], rim, 0.005);
      for (const post of [-0.5, -0.17, 0.17, 0.5]) a.box([0.03, wall, 0.08], [post * (w - 0.03), y, 0.2], color, 0.002);
      for (const z of [0.03, 0.142]) a.box([w - 0.05, 0.005, 0.008], [0, y + side * (wall / 2 + 0.001), z], rim, 0.002);
      a.box([wall, d - wall * 2, 0.17], [x, 0, 0.095], color, 0.003);
      a.box([wall + 0.008, d - 0.01, 0.034], [x, 0, h - 0.017], rim, 0.005);
      for (const post of SIDES) a.box([wall, 0.085, 0.07], [x, post * (d / 2 - 0.055), 0.21], color, 0.002);
    }
    a.closeUp(() => a.write("MOLE BREW", 0.034, [0, -d / 2 - 0.0015, 0.086], CREAM, [0, 0, 0], 0.0022));
    if (isBuried) return;
    along(CELLS[0] - 1, ((w - wall * 2) * (CELLS[0] - 1)) / CELLS[0], (x) => a.box([0.004, d - wall * 2, 0.13], [x, 0, 0.08], dark));
    along(CELLS[1] - 1, ((d - wall * 2) * (CELLS[1] - 1)) / CELLS[1], (y) => a.box([w - wall * 2, 0.004, 0.13], [0, y, 0.08], dark));
  });
}

export function eachCell(at: Vec, turn: number, place: (spot: Vec, i: number) => void): void {
  const [across, deep] = [(CRATE.w - CRATE.wall * 2) / CELLS[0], (CRATE.d - CRATE.wall * 2) / CELLS[1]];
  for (let i = 0; i < CELLS[0] * CELLS[1]; i += 1) {
    const [x, y] = [((i % CELLS[0]) - 1.5) * across, (Math.floor(i / CELLS[0]) - 1) * deep];
    place([at[0] + x * Math.cos(turn) - y * Math.sin(turn), at[1] + x * Math.sin(turn) + y * Math.cos(turn), at[2] + 0.016], i);
  }
}

export function chair(a: Carver, at: Vec, turn: number, cloth: number): void {
  a.at(at, [0, 0, turn], () => {
    for (const side of SIDES) {
      wire(a, [[side * 0.235, -0.235, 0.012], [side * 0.222, -0.222, 0.26], [side * 0.212, -0.205, 0.41], [side * 0.208, -0.12, 0.436], [side * 0.206, 0.06, 0.434], [side * 0.205, 0.17, 0.45], [side * 0.2, 0.218, 0.56], [side * 0.196, 0.262, 0.86]], 0.011, STEEL);
      wire(a, [[side * 0.206, 0.09, 0.432], [side * 0.216, 0.16, 0.33], [side * 0.236, 0.262, 0.012]], 0.011, STEEL);
      for (const y of [-0.235, 0.262]) turned(a, [[0.0165, 0], [0.0175, 0.004], [0.0165, 0.034], [0.012, 0.036]], [side * 0.236, y, 0], IRON, 12);
      turned(a, [[0.013, 0], [0.013, 0.012], [0, 0.016]], [side * 0.196, 0.261, 0.855], IRON, 12, { turn: [-0.13, 0, 0] });
      for (const z of [0.66, 0.78]) turned(a, [[0.009, 0], [0.008, 0.004], [0, 0.005]], [side * 0.165, 0.206 + (z - 0.6) * 0.14, z], STEEL, 10, { turn: [UP, 0, 0] });
    }
    a.box([0.4, 0.018, 0.018], [0, -0.13, 0.428], STEEL, 0.004);
    a.box([0.42, 0.41, 0.012], [0, -0.012, 0.45], WALNUT, 0.005);
    a.box([0.418, 0.408, 0.042], [0, -0.012, 0.472], cloth, 0.019);
    for (const y of [-0.19, 0.166]) a.box([0.36, 0.004, 0.002], [0, y, 0.4935], blend(cloth, SHADOW, 0.3));
    for (const x of SIDES) a.box([0.004, 0.36, 0.002], [x * 0.18, -0.012, 0.4935], blend(cloth, SHADOW, 0.3));
    a.at([0, 0.236, 0.72], [-0.13, 0, 0], () => {
      a.box([0.41, 0.012, 0.26], [0, 0.008, 0], WALNUT, 0.005);
      a.box([0.406, 0.036, 0.25], [0, -0.014, 0], cloth, 0.016);
      for (const [z, wide] of [[-0.1, 0.36], [0.1, 0.36]] as const) a.box([wide, 0.002, 0.004], [0, -0.0325, z], blend(cloth, SHADOW, 0.3));
      for (const x of SIDES) a.box([0.004, 0.002, 0.2], [x * 0.18, -0.0325, 0], blend(cloth, SHADOW, 0.3));
    });
  });
}
