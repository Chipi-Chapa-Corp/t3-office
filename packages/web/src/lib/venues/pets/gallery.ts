import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { CREAM, OAK, SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";

const INK = 0x1c1a20;
const CANVAS = -0.034;
const LAYER = 0.0035;
const DAB = [[1, 0], [1, 0.003], [0, 0.003]] as const;
const NAME = { size: 0.036, up: -0.225 } as const;

type Dab = (layer: number, [x, up]: readonly [number, number], [wide, high]: readonly [number, number], color: number, turn?: number) => void;

function hang(seed: number, name: string, ground: number, draw: (dab: Dab, a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(seed, 0);
    a.good("picture", () => {
      a.box([0.52, 0.03, 0.62], [0, -0.015, 0], OAK, 0.012);
      a.box([0.44, 0.012, 0.54], [0, -0.028, 0], ground);
      draw((layer, [x, up], [wide, high], color, turn = 0) => a.lathe(DAB, [x, CANVAS - layer * LAYER, up], color, 20, { turn: [UP, 0, turn], stretch: [wide, high, 1], isOpen: true }), a);
      a.print(name, NAME.size, [0, CANVAS - 0.004, NAME.up], CREAM, [0, 0, 0], 0.0026);
    });
    return a;
  };
}

const eyes = (dab: Dab, across: number, up: number, size: number): void => {
  for (const side of SIDES) {
    dab(4, [side * across, up], [size, size * 1.08], INK);
    dab(5, [side * across - size * 0.3, up + size * 0.35], [size * 0.3, size * 0.3], 0xffffff);
  }
};

const whiskers = (a: Carver, up: number): void => {
  for (const side of SIDES) for (const lean of [-0.012, 0.006, 0.024]) a.tube([[side * 0.045, CANVAS - 0.017, up], [side * 0.135, CANVAS - 0.017, up + lean]] satisfies Vec[], 0.0016, 0xfffaf0, 3);
};

export const GALLERY = {
  portrait_biscuit: hang(4431, "BISCUIT", 0x5a9684, (dab, a) => {
    for (const side of SIDES) dab(0, [side * 0.125, 0.115], [0.05, 0.036], 0xa85a2a, side * 0.5);
    dab(1, [0, 0.02], [0.158, 0.142], 0xd9803c);
    dab(2, [0, 0.055], [0.036, 0.105], CREAM);
    dab(2, [0, -0.045], [0.085, 0.062], CREAM);
    dab(3, [0, -0.02], [0.03, 0.021], 0xe89a94);
    eyes(dab, 0.088, 0.045, 0.021);
    whiskers(a, -0.045);
  }),
  portrait_thistle: hang(4432, "THISTLE", 0xd9a04a, (dab, a) => {
    for (const side of SIDES) {
      dab(0, [side * 0.055, 0.17], [0.034, 0.1], 0x9a7350, side * 0.16);
      dab(1, [side * 0.055, 0.165], [0.019, 0.078], 0xf0b0a0, side * 0.16);
    }
    dab(1, [0, -0.02], [0.115, 0.128], 0xa8805a);
    dab(2, [0, -0.082], [0.075, 0.056], CREAM);
    dab(3, [0, -0.052], [0.017, 0.012], 0xe88a88);
    eyes(dab, 0.068, 0.012, 0.02);
    whiskers(a, -0.075);
  }),
  portrait_comet: hang(4433, "COMET", 0x4f8fa8, (dab) => {
    for (const [turn, up] of [[0.45, 0.07], [-0.35, -0.03]] as const) dab(0, [0.115, up], [0.085, 0.034], 0xf6b08a, turn);
    dab(0, [-0.03, 0.105], [0.07, 0.036], 0xf6b08a, -0.35);
    dab(1, [-0.045, 0.02], [0.115, 0.078], 0xea7a4a);
    for (const [x, up] of [[0, 0.045], [0.022, 0.005], [-0.012, 0.0]] as const) dab(2, [x, up], [0.02, 0.018], 0xf6a070);
    dab(2, [-0.105, 0.036], [0.023, 0.023], 0xfff2cc);
    dab(3, [-0.107, 0.036], [0.013, 0.013], INK);
    for (const [x, up, size] of [[-0.175, 0.11, 0.012], [-0.16, 0.16, 0.017], [-0.18, 0.21, 0.009]] as const) dab(1, [x, up], [size, size], 0xd6eef0);
  }),
  portrait_houdini: hang(4434, "HOUDINI", 0xa85a5a, (dab, a) => {
    for (const side of SIDES) dab(0, [side * 0.09, 0.13], [0.042, 0.042], 0xc27a3a);
    dab(1, [0, 0.01], [0.15, 0.135], 0xe89a4e);
    for (const side of SIDES) dab(2, [side * 0.075, -0.05], [0.068, 0.06], CREAM);
    dab(3, [0, -0.012], [0.017, 0.012], 0xe88a88);
    eyes(dab, 0.066, 0.045, 0.024);
    dab(3, [0, -0.09], [0.019, 0.032], 0x4a3a30);
    dab(4, [0, -0.09], [0.006, 0.026], 0xe6dcc4);
    whiskers(a, -0.03);
    for (const x of [-0.18, -0.09, 0, 0.09, 0.18]) a.box([0.008, 0.004, 0.42], [x, CANVAS - 0.024, 0.03], 0xaeb6bd);
  }),
  portrait_professor: hang(4435, "PROFESSOR", 0x3f6f58, (dab) => {
    dab(0, [0, -0.09], [0.14, 0.09], 0xc93628);
    dab(1, [0, 0.045], [0.115, 0.125], 0xdb3a2c);
    for (const side of SIDES) dab(2, [side * 0.062, 0.03], [0.046, 0.058], 0xfdf5ea, side * 0.2);
    dab(3, [0, 0.01], [0.034, 0.062], 0xf6ecd6);
    dab(4, [0, -0.045], [0.014, 0.026], INK);
    for (const side of SIDES) dab(3, [side * 0.066, 0.046], [0.018, 0.018], 0xf4dc8a);
    for (const side of SIDES) dab(4, [side * 0.066, 0.046], [0.0085, 0.0085], INK);
  }),
  portrait_unknown: hang(4436, "NOBODY", 0x1d2623, (dab) => {
    for (const side of SIDES) {
      dab(1, [side * 0.062, 0.03], [0.036, 0.042], 0xe8b84a);
      dab(2, [side * 0.062, 0.03], [0.009, 0.034], INK);
    }
  }),
} satisfies Recipes;
