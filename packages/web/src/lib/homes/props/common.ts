import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LEAVES, LIT, OAK, PAINTED, SIDES, SPINES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";

export type Recipes = Readonly<Record<string, () => Carver>>;

export const PORCELAIN = 0xf3f1ea;
export const LINEN = 0xe9e2d2;

export function made(seed: number, draw: (a: Carver) => void, reach = 0.4): () => Carver {
  return () => {
    const a = new Carver(seed, reach);
    draw(a);
    return a;
  };
}

export function legs(a: Carver, w: number, d: number, h: number, middle: number, color: number, thick = 0.045): void {
  for (const x of SIDES) for (const y of SIDES) a.box([thick, thick, h], [x * (w / 2 - thick), middle + y * (d / 2 - thick), h / 2], color, 0, { taper: 1.15 });
}

function pillow(a: Carver, at: Vec, w: number, d: number, color: number, turn = 0): void {
  a.ball(0.5, at, color, 2, { stretch: [w, d, 0.17], turn: [0, 0, turn] });
}

function bed(a: Carver): void {
  const deep = 2.02;
  a.box([1.0, deep, 0.2], [0, -deep / 2, 0.24], OAK, 0.02);
  legs(a, 1, deep, 0.16, -deep / 2, WALNUT, 0.07);
  a.box([1.04, 0.06, 0.86], [0, -0.03, 0.47], OAK, 0.025);
  a.box([0.94, deep - 0.1, 0.18], [0, -deep / 2 - 0.02, 0.42], LINEN, 0.05);
  a.box([1.02, 1.42, 0.14], [0, -1.28, 0.49], WHITE, 0.05, PAINTED);
  a.box([1.03, 0.24, 0.05], [0, -0.63, 0.555], CREAM, 0.02);
  pillow(a, [0, -0.32, 0.56], 0.74, 0.44, CREAM);
}

function rug(a: Carver): void {
  a.box([2, 1.4, 0.012], [0, 0, 0.006], WHITE, 0, PAINTED);
  for (const [w, d, color] of [[1.84, 1.24, CREAM], [1.76, 1.16, WHITE], [0.9, 0.5, CREAM], [0.78, 0.38, WHITE]] as const) a.quad(w, d, [0, 0, 0.0125 + (2 - w) * 0.002], color, { turn: [UP, 0, 0], ...(color === WHITE ? PAINTED : {}) });
  for (const x of SIDES) along(16, 1.36, (y) => a.box([0.07, 0.03, 0.006], [x * 1.035, y, 0.004], CREAM));
}

function curtain(a: Carver): void {
  const folds = 9;
  const hang = (z: number, spread: number) => Array.from({ length: folds * 2 + 1 }, (_, i): Vec => [((i / (folds * 2)) * 0.52 - 0.26) * spread, -0.06 + (i % 2 ? 0.032 : -0.032), z]);
  a.sheet([hang(0.05, 1.06), hang(0.9, 0.94), hang(1.6, 0.96), hang(2.34, 1)], [0, 1, 1.2], () => ({ color: WHITE, code: 237 }), 30);
  a.tube([[-0.3, -0.06, 2.36], [0.3, -0.06, 2.36]], 0.014, BRASS, 6);
}

function kitchenRow(a: Carver, w: number): void {
  a.box([w, 0.56, 0.78], [0, -0.28, 0.47], WHITE, 0.01, PAINTED);
  a.box([w, 0.5, 0.09], [0, -0.25, 0.045], IRON);
  a.box([w + 0.01, 0.62, 0.04], [0, -0.31, 0.88], OAK, 0.012);
}

function sinkUnit(a: Carver): void {
  kitchenRow(a, 1.1);
  for (const x of SIDES) {
    a.box([0.5, 0.02, 0.66], [x * 0.27, -0.57, 0.48], WHITE, 0.01, PAINTED);
    a.box([0.02, 0.03, 0.14], [x * 0.07, -0.59, 0.66], BRASS, 0.008);
  }
  a.box([0.5, 0.4, 0.03], [-0.2, -0.32, 0.905], PORCELAIN, 0.012);
  a.box([0.42, 0.32, 0.01], [-0.2, -0.32, 0.923], 0xb9bfbe);
  a.tube([[-0.2, -0.06, 0.9], [-0.2, -0.06, 1.16], [-0.2, -0.1, 1.21], [-0.2, -0.2, 1.21], [-0.2, -0.23, 1.16]], 0.014, BRASS, 7);
  a.box([0.34, 0.36, 0.02], [0.32, -0.3, 0.91], STEEL);
  along(4, 0.28, (x) => a.cylinder(0.1, 0.012, [0.32 + x, -0.3, 1.02], PORCELAIN, 0, 12, { turn: [0, UP, 0.12] }));
}

function stoveUnit(a: Carver): void {
  a.box([0.6, 0.56, 0.86], [0, -0.28, 0.45], CREAM, 0.015);
  a.box([0.46, 0.02, 0.34], [0, -0.565, 0.4], 0x1c1f24, 0.01);
  a.tube([[-0.21, -0.59, 0.63], [0.21, -0.59, 0.63]], 0.012, STEEL, 6);
  along(4, 0.5, (x) => a.cylinder(0.022, 0.03, [x, -0.56, 0.77], IRON, 0, 8, { turn: [UP, 0, 0] }));
  a.box([0.58, 0.54, 0.02], [0, -0.28, 0.89], 0x2a2d33, 0.005);
  for (const x of SIDES) for (const y of [-0.14, -0.41]) a.ring(0.075, 0.008, [x * 0.15, y, 0.91], IRON, 12, 4);
}

function kettle(a: Carver): void {
  turned(a, [[0.09, 0], [0.105, 0.04], [0.085, 0.13], [0.04, 0.16], [0, 0.165]], [0, 0, 0], WHITE, 14, PAINTED);
  a.ball(0.014, [0, 0, 0.175], IRON, 1);
  a.tube([[0.08, 0, 0.07], [0.14, 0, 0.11], [0.155, 0, 0.15]], 0.014, WHITE, 6, PAINTED);
  a.ring(0.075, 0.009, [0, 0, 0.13], IRON, 10, 5, [UP, 0, 0], Math.PI);
}

function fridge(a: Carver): void {
  a.box([0.58, 0.58, 1.34], [0, -0.3, 0.71], WHITE, 0.07, PAINTED);
  a.box([0.56, 0.012, 0.012], [0, -0.592, 1.06], IRON);
  for (const z of [0.95, 1.16]) a.box([0.025, 0.04, 0.14], [0.22, -0.61, z], STEEL, 0.01);
  for (const [x, z, color] of [[-0.12, 1.22, 0xf0c04c], [-0.02, 1.16, CREAM], [-0.14, 0.84, 0xd4544a], [0.02, 0.8, CREAM]] as const) a.box([0.09, 0.006, 0.11], [x, -0.594, z], color, 0, { turn: [0, 0.08 * (x * 10), 0] });
}

function wardrobe(a: Carver): void {
  a.box([1.0, 0.54, 1.86], [0, -0.28, 1.0], WHITE, 0.015, PAINTED);
  a.box([1.08, 0.6, 0.07], [0, -0.29, 1.95], WALNUT, 0.02);
  a.box([1.04, 0.56, 0.08], [0, -0.28, 0.05], WALNUT);
  for (const x of SIDES) {
    a.box([0.46, 0.02, 1.7], [x * 0.24, -0.555, 1.02], WHITE, 0.01, PAINTED);
    a.box([0.34, 0.012, 1.0], [x * 0.24, -0.568, 1.28], WALNUT, 0.004);
    a.ball(0.02, [x * 0.045, -0.58, 1.0], BRASS, 1);
  }
}

function nightstand(a: Carver): void {
  a.box([0.4, 0.36, 0.44], [0, -0.2, 0.32], OAK, 0.015);
  legs(a, 0.4, 0.36, 0.12, -0.2, WALNUT, 0.035);
  a.box([0.34, 0.02, 0.17], [0, -0.385, 0.42], WALNUT, 0.006);
  a.ball(0.014, [0, -0.4, 0.42], BRASS, 1);
}

function radiator(a: Carver): void {
  along(9, 0.76, (x) => a.box([0.065, 0.1, 0.52], [x, -0.08, 0.36], PORCELAIN, 0.022));
  a.tube([[-0.36, -0.08, 0.1], [-0.36, -0.08, 0], [-0.36, -0.08, 0.12]], 0.012, STEEL, 6);
  a.cylinder(0.025, 0.05, [0.42, -0.08, 0.56], IRON, 0, 8, { turn: [0, UP, 0] });
}

function table(a: Carver): void {
  a.box([1.1, 0.7, 0.035], [0, 0, 0.735], OAK, 0.012);
  a.box([0.94, 0.54, 0.07], [0, 0, 0.68], WALNUT);
  legs(a, 1.02, 0.62, 0.7, 0, WALNUT);
}

function chair(a: Carver): void {
  a.box([0.4, 0.4, 0.04], [0, 0, 0.45], WHITE, 0.015, PAINTED);
  legs(a, 0.38, 0.38, 0.44, 0, WALNUT, 0.034);
  for (const x of SIDES) a.box([0.034, 0.034, 0.46], [x * 0.17, 0.18, 0.68], WALNUT, 0, { turn: [-0.09, 0, 0] });
  for (const z of [0.68, 0.84]) a.box([0.36, 0.022, 0.09], [0, 0.185 + (z - 0.5) * 0.09, z], WHITE, 0.01, PAINTED);
}

function tub(a: Carver): void {
  const profile = [[0.24, 0.08], [0.33, 0.18], [0.37, 0.4], [0.39, 0.55], [0.43, 0.57], [0.41, 0.6], [0.36, 0.56], [0.33, 0.4], [0.27, 0.22], [0, 0.18]] as const;
  a.lathe(profile, [0, -0.41, 0], PORCELAIN, 18, { stretch: [1.75, 0.9, 1], smooth: 60, isOpen: true });
  a.cylinder(0.33, 0.01, [0, -0.41, 0.42], 0xa9cfd2, 0, 18);
  for (const x of SIDES) for (const y of SIDES) a.ball(0.05, [x * 0.42, -0.41 + y * 0.2, 0.06], BRASS, 1);
  a.tube([[0.62, -0.06, 0], [0.62, -0.06, 0.78], [0.5, -0.12, 0.8], [0.46, -0.2, 0.74]], 0.014, BRASS, 7);
}

function basin(a: Carver): void {
  a.cylinder(0.07, 0.7, [0, -0.2, 0], PORCELAIN, 0.01, 12);
  turned(a, [[0.08, 0], [0.24, 0.1], [0.27, 0.15], [0.24, 0.16], [0.18, 0.08], [0, 0.05]], [0, -0.28, 0.68], PORCELAIN, 16);
  a.tube([[0, -0.03, 0.8], [0, -0.03, 0.94], [0, -0.12, 0.95], [0, -0.14, 0.91]], 0.012, BRASS, 6);
  a.box([0.46, 0.03, 0.62], [0, -0.02, 1.5], OAK, 0.012);
  a.box([0.4, 0.008, 0.56], [0, -0.038, 1.5], 0xc4d8dc, 0, { glass: true });
}

function toilet(a: Carver): void {
  a.box([0.4, 0.17, 0.34], [0, -0.09, 0.62], PORCELAIN, 0.03);
  turned(a, [[0.11, 0], [0.1, 0.16], [0.19, 0.36], [0.2, 0.4], [0, 0.4]], [0, -0.38, 0], PORCELAIN, 14);
  a.cylinder(0.205, 0.03, [0, -0.38, 0.4], OAK, 0.01, 14);
  a.cylinder(0.02, 0.012, [0, -0.09, 0.79], STEEL, 0, 8);
}

function floorLamp(a: Carver): void {
  a.cylinder(0.14, 0.025, [0, 0, 0], IRON, 0.008, 14);
  a.cylinder(0.012, 1.4, [0, 0, 0.02], BRASS, 0, 6);
  turned(a, [[0.2, 0], [0.13, 0.24]], [0, 0, 1.36], 0xffe0a8, 14, LIT);
}

function ceilingLamp(a: Carver): void {
  a.cylinder(0.05, 0.03, [0, 0, -0.03], BRASS, 0, 10);
  a.cylinder(0.006, 0.36, [0, 0, -0.38], IRON, 0, 4);
  turned(a, [[0.19, 0], [0.17, 0.05], [0.05, 0.13], [0.02, 0.16]], [0, 0, -0.52], WHITE, 14, PAINTED);
  a.ball(0.055, [0, 0, -0.5], 0xffe2ae, 2, LIT);
}

function geranium(a: Carver): void {
  turned(a, [[0.07, 0], [0.095, 0.14], [0.1, 0.14], [0, 0.13]], [0, 0, 0], 0xb5613c, 12);
  for (let i = 0; i < 9; i += 1) a.ball(0.07, [Math.cos(i * 2.4) * 0.085, Math.sin(i * 2.4) * 0.085, 0.2 + (i % 3) * 0.045], any(a, LEAVES), 1, { rough: 0.3, sway: 0.1 });
  for (let i = 0; i < 6; i += 1) a.ball(0.034, [Math.cos(i * 1.9) * 0.09, Math.sin(i * 1.9) * 0.09, 0.33 + (i % 2) * 0.05], i % 3 ? 0xd9434a : 0xec6d6a, 1, { sway: 0.15 });
}

function monstera(a: Carver): void {
  turned(a, [[0.13, 0], [0.17, 0.3], [0.18, 0.3], [0, 0.28]], [0, 0, 0], WHITE, 14, PAINTED);
  for (let i = 0; i < 11; i += 1) {
    const [turn, up, reach] = [i * 2.4, 0.62 + (i % 5) * 0.19, 0.2 + (i % 3) * 0.09];
    const tip: Vec = [Math.cos(turn) * reach, Math.sin(turn) * reach, up];
    a.tube([[0, 0, 0.28], [tip[0] * 0.4, tip[1] * 0.4, up * 0.8], tip], 0.009, 0x55703f, 4, { sway: 0.08 });
    a.leaf(0.34, 0.27, tip, [0.35, 0, turn - UP], 0x7cab58, 0x2f6238, 0.2);
  }
}

function bookcase(a: Carver): void {
  a.box([0.9, 0.02, 1.9], [0, -0.01, 0.95], WALNUT);
  for (const x of SIDES) a.box([0.03, 0.28, 1.9], [x * 0.44, -0.14, 0.95], OAK);
  for (let row = 0; row < 6; row += 1) {
    const z = 0.06 + row * 0.362;
    a.box([0.86, 0.28, 0.025], [0, -0.14, z], OAK);
    if (row === 5) break;
    for (let x = -0.42; x < 0.36; ) {
      const [t, h] = [0.028 + a.random() * 0.035, 0.2 + a.random() * 0.1];
      if (a.random() < 0.86) a.box([t - 0.003, 0.2, h], [x + t / 2, -0.13, z + 0.013 + h / 2], any(a, SPINES));
      x += t;
    }
  }
}

function doormat(a: Carver): void {
  a.box([0.72, 0.44, 0.02], [0, 0, 0.01], 0x8a6a44, 0.006);
  a.box([0.62, 0.34, 0.004], [0, 0, 0.021], 0x5c452c);
}

function flatDoor(a: Carver): void {
  a.box([0.88, 0.045, 2.02], [0, 0, 1.01], WHITE, 0.006, PAINTED);
  for (const [z, h] of [[0.5, 0.66], [1.42, 0.9]] as const) for (const x of SIDES) for (const y of SIDES) a.box([0.3, 0.012, h], [x * 0.2, y * 0.026, z], WHITE, 0.005, PAINTED);
  for (const y of SIDES) {
    a.cylinder(0.024, 0.012, [0.37, y * 0.022, 1.02], BRASS, 0, 10, { turn: [y * UP, 0, 0] });
    a.tube([[0.37, y * 0.03, 1.02], [0.37, y * 0.07, 1.02], [0.27, y * 0.07, 1.02]], 0.009, BRASS, 6);
  }
  a.cylinder(0.012, 0.01, [0, -0.028, 1.5], BRASS, 0, 8, { turn: [UP, 0, 0] });
}

function mug(a: Carver): void {
  turned(a, [[0.034, 0], [0.038, 0.085], [0.032, 0.085], [0.03, 0.02], [0, 0.02]], [0, 0, 0], WHITE, 10, PAINTED);
  a.ring(0.024, 0.006, [0.045, 0, 0.045], WHITE, 8, 4, [UP, 0, 0]);
}

function plates(a: Carver): void {
  for (let i = 0; i < 4; i += 1) disc(a, 0.11 - i * 0.003, 0.012, [0, 0, i * 0.014], i % 2 ? CREAM : 0x7f9fb5, 14);
}

function shoes(a: Carver): void {
  for (const x of SIDES) {
    a.ball(0.5, [x * 0.07, -0.04, 0.04], WHITE, 2, { stretch: [0.1, 0.27, 0.09], ...PAINTED });
    a.cylinder(0.04, 0.07, [x * 0.07, 0.05, 0.04], WHITE, 0.01, 8, PAINTED);
  }
}

export const HOME_PROPS: Recipes = {
  home_bed: made(1, bed),
  home_rug: made(2, rug, 0),
  home_curtain: made(3, curtain, 0),
  home_sink: made(4, sinkUnit),
  home_stove: made(5, stoveUnit),
  home_counter: made(6, (a) => {
    kitchenRow(a, 0.6);
    for (const [z, h] of [[0.72, 0.2], [0.36, 0.44]] as const) {
      a.box([0.55, 0.02, h], [0, -0.57, z], WHITE, 0.01, PAINTED);
      a.box([0.16, 0.03, 0.02], [0, -0.59, z + h / 2 - 0.06], BRASS, 0.008);
    }
  }),
  home_kettle: made(7, kettle),
  home_fridge: made(8, fridge),
  home_wardrobe: made(9, wardrobe),
  home_nightstand: made(10, nightstand),
  home_radiator: made(11, radiator),
  home_table: made(12, table),
  home_chair: made(13, chair),
  home_tub: made(14, tub),
  home_basin: made(15, basin),
  home_toilet: made(16, toilet),
  home_floor_lamp: made(17, floorLamp),
  home_ceiling_lamp: made(18, ceilingLamp, 0),
  home_geranium: made(19, geranium),
  home_monstera: made(20, monstera),
  home_bookcase: made(21, bookcase),
  home_doormat: made(22, doormat, 0),
  home_door: made(23, flatDoor, 0),
  home_mug: made(24, mug, 0.1),
  home_plates: made(25, plates, 0.1),
  home_shoes: made(26, shoes, 0.2),
};

export { TAU };
