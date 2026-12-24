import { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import { blend, GLOW_CODE, mix, type Vec } from "../../world/sculptor.ts";
import { KILN } from "./sizes.ts";
import { IRON, STEEL, TAU, UP } from "../../world/shopJoinery.ts";

const HALF_BRICKS = 44;
const COURSE = 0.15;
const BRICKS = [0x9c4a35, 0xa95a40, 0x8a4032, 0xb56c4e, 0x74382e, 0x9f5a46] as const;
const SOOT = 0x2a1d1a;
const MORTAR = 0xcdb79c;
const SHOULDER = 1.42;
const NECK = 0.4;
const FRAME = 14;
const LINING = [[0.98, KILN.floor], [1, 0.75], [1, 1.1], [0.9, KILN.mouth.crown + 0.02], [0.68, 1.62], [0.01, 1.86]] as const;
const LINING_SIDES = 24;
const MOUTH_TURN = 0.5;

function girthAt(z: number): number {
  if (z < SHOULDER) return KILN.radius - 0.05 * Math.sin((z / SHOULDER) * Math.PI);
  const share = Math.min(1, (z - SHOULDER) / 1.65);
  return mix(KILN.radius, NECK, share * share * (3 - 2 * share) * 0.86 + share * 0.14);
}

const around = (radius: number, turn: number, z: number): Vec => [Math.sin(turn) * radius, -Math.cos(turn) * radius, z];

function crownAt(x: number): number {
  const { half, spring, crown } = KILN.mouth;
  return spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
}

function wall(a: Carver): void {
  const courses = Math.round(KILN.height / COURSE);
  const rows = Array.from({ length: courses + 1 }, (_, course) => {
    const z = course * COURSE;
    const set = course % 2 ? 0.006 : -0.004;
    return Array.from({ length: HALF_BRICKS + 1 }, (__, i) => around(girthAt(z) + set, (i / HALF_BRICKS - 0.5) * TAU, z));
  });
  const tones = Array.from({ length: courses * HALF_BRICKS }, () => BRICKS[Math.floor(a.random() * BRICKS.length)]!);
  a.sheet(rows, [0, 0, 1.2], (course, i) => {
    const turn = ((i + 0.5) / HALF_BRICKS - 0.5) * TAU;
    const z = (course + 0.5) * COURSE;
    const x = Math.sin(turn) * girthAt(z);
    const isMouth = Math.abs(turn) < 1 && Math.abs(x) < KILN.mouth.half && z > KILN.sill && z < crownAt(x);
    if (isMouth) return null;
    const brick = Math.floor((i + (course % 2)) / 2) % (HALF_BRICKS / 2);
    const soot = Math.max(0, 1 - Math.abs(turn) / 0.55) * Math.max(0, 1 - Math.abs(z - KILN.mouth.crown - 0.2) / 0.5) * 0.7 + Math.max(0, z - 2.7) * 0.35;
    return { color: blend(tones[course * (HALF_BRICKS / 2) + brick]!, SOOT, soot) };
  }, 12);
}

function mouth(a: Carver): void {
  const { half, spring } = KILN.mouth;
  const front = (x: number) => -Math.sqrt(KILN.radius ** 2 - x * x) - 0.012;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i += 1) {
      const z = KILN.sill + (i + 0.5) * ((spring - KILN.sill) / 5);
      a.box([i % 2 ? 0.11 : 0.15, 0.2, (spring - KILN.sill) / 5 - 0.012], [side * (half + 0.055), front(half) + 0.06, z], BRICKS[(i * 2 + side + 1) % BRICKS.length]!, 0.008);
    }
  }
  for (let i = 0; i < FRAME; i += 1) {
    const turn = ((i + 0.5) / FRAME) * Math.PI;
    const [x, z] = [Math.cos(turn) * (half + 0.06), spring + Math.sin(turn) * (KILN.mouth.crown - spring + 0.06)];
    a.box([0.085, 0.2, 0.15], [x, front(x) + 0.06, z], BRICKS[(i * 5) % BRICKS.length]!, 0.008, { turn: [0, UP - turn, 0] });
  }
  a.box([half * 2 + 0.34, 0.34, 0.07], [0, front(half) + 0.02, KILN.sill - 0.03], MORTAR, 0.015);
}

function line(a: Carver, girth: number, skinAt: (z: number) => Skin): void {
  const rows = LINING.map(([radius, z]) => Array.from({ length: LINING_SIDES + 1 }, (_, i) => around(radius * girth, (i / LINING_SIDES - 0.5) * TAU, z)));
  a.sheet(rows, [0, 0, 1], (row, i) => {
    const turn = ((i + 0.5) / LINING_SIDES - 0.5) * TAU;
    const z = (LINING[row]![1] + LINING[row + 1]![1]) / 2;
    return Math.abs(turn) < MOUTH_TURN && z < KILN.mouth.crown ? null : skinAt(z);
  }, 60);
}

function inside(a: Carver): void {
  a.cylinder(0.98, 0.05, [0, 0, KILN.floor - 0.02], 0x6e4536, 0, 20);
  line(a, 1, (z) => ({ color: blend(0x9a6a50, SOOT, Math.max(0, z - 1) * 0.6) }));
}

export const KILN_MODELS = {
  kiln: () => {
    const a = new Carver(4101, 0.5);
    a.cylinder(KILN.radius + 0.12, 0.09, [0, 0, 0], 0x8f8478, 0.02, 32);
    wall(a);
    mouth(a);
    inside(a);
    for (const z of [0.3, 1.5, 2.12, 2.84]) {
      a.ring(girthAt(z) + 0.012, 0.017, [0, 0, z], IRON, 40, 5);
      a.box([0.06, 0.05, 0.09], around(girthAt(z) + 0.03, 1.1, z), IRON, 0.01, { turn: [0, 0, 1.1] });
    }
    a.lathe([[NECK + 0.02, 3.36], [NECK + 0.1, 3.42], [NECK + 0.1, 3.52], [NECK + 0.02, 3.62]], [0, 0, 0], BRICKS[4], 28);
    for (const [turn, z] of [[1.6, 0.62], [-1.6, 0.62], [2.7, 0.62]] as const) {
      a.box([0.34, 0.16, 0.3], around(KILN.radius + 0.02, turn, z), IRON, 0.02, { turn: [0, 0, turn] });
      a.box([0.24, 0.02, 0.05], around(KILN.radius + 0.105, turn, z - 0.04), 0xffa94a, 0, { turn: [0, 0, turn], glow: true });
    }
    a.cylinder(0.07, 0.03, around(KILN.radius + 0.02, 0.72, 1.24), 0xe9e0cc, 0.004, 16, { turn: [UP, 0, 0.72] });
    a.ring(0.072, 0.009, around(KILN.radius + 0.05, 0.72, 1.24), IRON, 16, 5, [UP, 0, 0.72]);
    return a;
  },
  kiln_shelf: () => {
    const a = new Carver(4102, 0.3);
    a.box([0.98, 0.72, 0.022], [0, 0, 0.011], 0xd8c6a8, 0.006);
    for (const x of [-0.42, 0.42]) for (const y of [-0.28, 0.28]) a.box([0.06, 0.06, 0.36], [x, y, -0.18], 0xcbb594, 0.005);
    return a;
  },
  kiln_door: () => {
    const a = new Carver(4103, 0.2);
    const { half, spring, crown } = KILN.mouth;
    const outline = [[0, KILN.sill], [half * 2, KILN.sill], ...Array.from({ length: 11 }, (_, i) => {
      const turn = (i / 10) * Math.PI;
      return [half + Math.cos(turn) * half, spring + Math.sin(turn) * (crown - spring)];
    })].map(([x, z]) => [x!, z! - KILN.sill] as const);
    a.at([0, 0.05, 0], [UP, 0, 0], () => a.plate(outline, 0.1, [0, 0, 0], 0x86705f, 0.012));
    for (let row = 0; row < 6; row += 1) for (let i = 0; i < 4; i += 1) {
      const [x, z] = [0.115 + i * 0.21 + (row % 2) * 0.03, 0.09 + row * 0.115];
      if (Math.hypot((x - half) / half, Math.max(0, z + 0.05 + KILN.sill - spring) / (crown - spring)) < 0.96) a.box([0.18, 0.02, 0.095], [x, -0.058, z], BRICKS[(row * 3 + i * 2) % BRICKS.length]!, 0.006);
    }
    for (let row = 0; row < 6; row += 1) for (let i = 0; i < 4; i += 1) {
      const [x, z] = [0.115 + i * 0.21 - (row % 2) * 0.03, 0.09 + row * 0.115];
      if (Math.hypot((x - half) / half, Math.max(0, z + 0.05 + KILN.sill - spring) / (crown - spring)) < 0.96) a.box([0.2, 0.016, 0.106], [x, 0.054, z], blend(0xd9c3a0, SOOT, 0.12 + a.random() * 0.2), 0.006);
    }
    for (const z of [0.16, 0.6]) {
      a.box([0.74, 0.014, 0.05], [0.37, -0.074, z], IRON, 0.004);
      a.cylinder(0.026, 0.1, [0, -0.06, z - 0.05], IRON, 0.004, 10);
    }
    a.ring(0.045, 0.011, [half, -0.078, 0.38], STEEL, 14, 5, [UP, 0, 0]);
    a.tube([[0.74, -0.075, 0.3], [0.74, -0.13, 0.32], [0.74, -0.13, 0.46], [0.74, -0.075, 0.48]], 0.012, STEEL, 6);
    return a;
  },
  kiln_fire: () => {
    const a = new Carver(4104, 0);
    line(a, 0.97, (z) => ({ color: blend(0xffb45a, 0xe2521f, Math.min(1, z / 1.7)), code: GLOW_CODE }));
    a.cylinder(0.94, 0.012, [0, 0, KILN.floor + 0.03], 0xff9a45, 0, 20, { glow: true });
    return a;
  },
};
