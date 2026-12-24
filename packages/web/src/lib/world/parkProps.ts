import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import type { Vec } from "./sculptor.ts";

const { cream, navy, ink, oak, walnut, red, lemon, leaf, lime, amber, orange, white, stone, brick } = PAINT;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const RIBS = 8;

function parasol(): Carver {
  const a = new Carver(71, 0.9);
  a.cylinder(0.26, 0.07, [0, 0, 0], ink, 0.02, 12);
  a.cylinder(0.028, 2.62, [0, 0, 0], oak, 0, 8);
  a.ball(0.05, [0, 0, 2.68], navy, 1);
  const rib = (i: number, r: number, z: number): Vec => [Math.cos((i / RIBS) * TAU) * r, Math.sin((i / RIBS) * TAU) * r, z];
  const slope = [[0.03, 2.62], [0.72, 2.47], [1.42, 2.2], [1.44, 2.05]] as const;
  for (let i = 0; i < RIBS; i += 1) {
    for (let k = 1; k < slope.length; k += 1) {
      const [[r0, z0], [r1, z1]] = [slope[k - 1]!, slope[k]!];
      a.skin([rib(i, r0, z0), rib(i, r1, z1)], [rib(i + 1, r0, z0), rib(i + 1, r1, z1)], [0, 0, 1.2], white, { paint: true });
    }
    a.tube([rib(i, 0.03, 2.3), rib(i, 0.72, 2.45)], 0.012, oak, 4);
  }
  return a;
}

function picnicBlanket(): Carver {
  const a = new Carver(72, 0.4);
  const [columns, rows, cell] = [7, 6, 0.3];
  for (let i = 0; i < columns; i += 1) {
    for (let j = 0; j < rows; j += 1) a.box([cell, cell, 0.03], [(i - (columns - 1) / 2) * cell, (j - (rows - 1) / 2) * cell, 0.025], i % 2 && j % 2 ? red : i % 2 || j % 2 ? 0xeda8a0 : cream);
  }
  a.box([0.46, 0.3, 0.17], [0, 0.1, 0.125], 0xc68a4c, 0.03, { foot: walnut });
  a.box([0.24, 0.32, 0.025], [0.12, 0.1, 0.22], oak, 0.01);
  a.ring(0.13, 0.014, [0, 0.1, 0.2], walnut, 10, 4, [Math.PI / 2, 0, 0], Math.PI);
  a.box([0.27, 0.2, 0.035], [-0.5, -0.2, 0.06], navy, 0.006, { turn: [0, 0, 0.4] });
  a.box([0.25, 0.18, 0.02], [-0.5, -0.2, 0.085], white, 0, { turn: [0, 0, 0.4] });
  a.cylinder(0.13, 0.015, [0.1, -0.35, 0.04], white, 0, 12);
  for (const [x, y, color] of [[0.05, -0.33, red], [0.15, -0.32, lemon], [0.1, -0.42, leaf]] as const) a.ball(0.045, [x, y, 0.095], color, 1);
  for (const [x, y] of [[0.42, -0.1], [0.55, 0.14]] as const) a.cylinder(0.035, 0.09, [x, y, 0.04], amber, 0, 8);
  return a;
}

function hammock(): Carver {
  const a = new Carver(73, 0.6);
  a.box([2.7, 0.09, 0.08], [0, 0, 0.05], oak, 0.02);
  for (const s of SIDES) {
    a.box([0.09, 1.1, 0.08], [s * 1.1, 0, 0.05], oak, 0.02);
    a.box([0.09, 0.09, 1.35], [s * 1.52, 0, 0.66], oak, 0.02, { turn: [0, s * 0.33, 0] });
    for (const y of [-0.34, -0.12, 0.12, 0.34]) a.tube([[s * 1.72, 0, 1.24], [s * 1.18, y, 0.94]], 0.01, cream, 4);
    a.tube([[s * 1.18, -0.42, 0.95], [s * 1.18, 0.42, 0.95]], 0.022, walnut, 5);
  }
  const sag = Array.from({ length: 13 }, (_, i) => -1.18 + (i / 12) * 2.36);
  const stripes = [brick, cream, navy, cream, brick, cream] as const;
  stripes.forEach((color, k) => {
    const edge = (y: number) => sag.map((x): Vec => [x, y, 0.94 - 0.46 * (1 - (x / 1.18) ** 2) + 0.35 * y * y]);
    a.skin(edge(-0.42 + k * 0.14), edge(-0.28 + k * 0.14), [0, 0, -3], color);
  });
  a.box([0.34, 0.5, 0.11], [-0.86, 0, 0.79], amber, 0.05, { turn: [0, 0.55, 0] });
  return a;
}

function litterBin(): Carver {
  const a = new Carver(74, 0.4);
  a.cylinder(0.19, 0.78, [0, 0, 0.04], ink, 0, 12);
  for (let i = 0; i < 14; i += 1) {
    const turn = (i / 14) * TAU;
    a.box([0.03, 0.075, 0.68], [Math.cos(turn) * 0.215, Math.sin(turn) * 0.215, 0.42], oak, 0.006, { turn: [0, 0, turn] });
  }
  a.ring(0.215, 0.022, [0, 0, 0.82], navy, 16, 5);
  a.ring(0.215, 0.016, [0, 0, 0.09], navy, 16, 4);
  return a;
}

function vegetableBed(): Carver {
  const a = new Carver(75, 0.5);
  for (const s of SIDES) {
    a.box([2.3, 0.06, 0.38], [0, s * 0.45, 0.19], oak, 0.012, { foot: walnut });
    a.box([0.06, 0.84, 0.38], [s * 1.12, 0, 0.19], oak, 0.012, { foot: walnut });
    for (const y of [-0.41, 0.41]) a.box([0.08, 0.08, 0.46], [s * 1.08, y, 0.23], walnut, 0.01);
  }
  a.box([2.2, 0.86, 0.1], [0, 0, 0.29], 0x5b4031);
  for (let i = 0; i < 4; i += 1) {
    for (const y of [-0.22, 0.2]) {
      const x = -0.92 + i * 0.27;
      for (let k = 0; k < 6; k += 1) a.ball(0.075, [x + Math.cos(k * 1.05) * 0.06, y + Math.sin(k * 1.05) * 0.06, 0.38 + (k % 2) * 0.03], k % 2 ? lime : leaf, 1, { rough: 0.3 });
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const x = 0.32 + i * 0.3;
    for (const y of [-0.2, 0.2]) {
      a.tube([[x, y, 0.32], [x, y * 0.55, 1.12]], 0.012, walnut, 4);
      for (let k = 0; k < 4; k += 1) a.leaf(0.24, 0.13, [x, y * (1 - k * 0.11), 0.42 + k * 0.17], [0.3, 0, k * 2.2 + i], leaf, 0x3f7a3a, 0.2);
      a.ball(0.045, [x + 0.07, y * 0.85, 0.56], red, 1);
      a.ball(0.04, [x - 0.06, y * 0.7, 0.78], i === 1 ? orange : red, 1);
    }
  }
  a.box([0.14, 0.02, 0.1], [-0.3, -0.36, 0.47], stone);
  a.box([0.02, 0.02, 0.18], [-0.3, -0.35, 0.36], walnut);
  return a;
}

export const PARK_PROPS: Record<string, () => Carver> = {
  parasol,
  picnic_blanket: picnicBlanket,
  hammock,
  litter_bin: litterBin,
  vegetable_bed: vegetableBed,
};
