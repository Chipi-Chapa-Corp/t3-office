import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { KEEPER } from "./sizes.ts";

const [OAK, OAK_DARK, SEAM, BRASS, BRASS_DARK, PAPER, INK, HOLLOW, THROAT] = [0x7d5330, 0x452b18, 0x100a06, 0xc09848, 0x745829, 0xe3d6b4, 0x17130f, 0x050403, 0x5a2430] as const;
const SIDES = [-1, 1] as const;
const [TAU, UP] = [Math.PI * 2, Math.PI / 2];
const { wide, deep } = KEEPER;
export const PART = 4;

function face(a: Carver, x: number, z: number, w: number, h: number, color: number, y = -deep / 2): void {
  a.box([w - 0.035, 0.05, h - 0.035], [x, y + 0.005, z], color, 0.014);
  a.quad(0.2, 0.075, [x, y - 0.0215, z + h * 0.2], BRASS_DARK);
  a.quad(0.17, 0.052, [x, y - 0.0225, z + h * 0.2], PAPER);
  a.box([0.18, 0.018, 0.028], [x, y - 0.028, z - h * 0.12], BRASS, 0.006);
}

const part = (seed: number, columns: number, rows: number, shrink: number) => () => {
  const a = new Carver(seed, 0.3);
  const w = wide - shrink;
  a.box([w, deep - 0.05, PART - 0.06], [0, 0, PART / 2], OAK_DARK, 0.03);
  for (const z of [0.05, PART - 0.07]) a.box([w + 0.12, deep + 0.03, 0.1], [0, 0.01, z], OAK, 0.03);
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    face(a, (column - (columns - 1) / 2) * ((w - 0.1) / columns), 0.14 + (row + 0.5) * ((PART - 0.32) / rows), (w - 0.1) / columns, (PART - 0.32) / rows, blend(OAK_DARK, OAK, 0.35 + a.random() * 0.65));
  }
  for (const side of SIDES) {
    a.tube([[side * (w / 2 + 0.12), -deep / 2 + 0.05, 0.05], [side * (w / 2 + 0.12), -deep / 2 + 0.05, PART - 0.05]], 0.032, BRASS, 8, { smooth: 80 });
    for (const z of [0.5, 2, 3.5]) a.tube([[side * w * 0.5, -deep / 2 + 0.12, z], [side * (w / 2 + 0.12), -deep / 2 + 0.05, z]], 0.02, BRASS_DARK, 6);
    for (let row = 0; row < 5; row += 1) a.quad(deep * 0.76, 0.6, [side * (w / 2 + 0.004), 0, 0.5 + row * 0.75], blend(OAK_DARK, OAK, a.random() * 0.5), { turn: [0, 0, side * UP] });
  }
  return a;
};

export const BEAST = {
  keeper_low: part(6201, 3, 6, 0),
  keeper_middle: part(6202, 4, 8, 0.24),
  keeper_top: () => {
    const a = part(6203, 2, 5, 0.5)();
    a.box([1.5, 0.06, 0.74], [0, -deep / 2 - 0.02, 2.62], BRASS, 0.02);
    a.box([1.38, 0.03, 0.62], [0, -deep / 2 - 0.05, 2.62], PAPER, 0.006);
    a.print("KEEPER", 0.23, [0, -deep / 2 - 0.067, 2.68], INK, [0, 0, 0], 0.015);
    a.print("DO NOT WAKE", 0.075, [0, -deep / 2 - 0.067, 2.43], 0x9b3b32, [0, 0, 0], 0.005);
    return a;
  },
  keeper_drawer: () => {
    const a = new Carver(6204, 0.2);
    face(a, 0, 0, 1, 0.58, OAK, 0);
    for (const side of SIDES) a.box([0.03, 0.86, 0.4], [side * 0.42, 0.45, -0.04], OAK_DARK);
    a.box([0.84, 0.86, 0.03], [0, 0.45, -0.23], OAK_DARK);
    a.quad(0.8, 0.3, [0, 0.86, -0.02], HOLLOW);
    for (let i = 0; i < 9; i += 1) a.box([0.72, 0.012, 0.3], [0, 0.1 + i * 0.075, -0.06 + (a.random() - 0.5) * 0.05], blend(PAPER, OAK, a.random() * 0.3), 0, { turn: [(a.random() - 0.5) * 0.2, 0, 0] });
    return a;
  },
  keeper_foot: () => {
    const a = new Carver(6205, 0.2);
    a.lathe([[0.24, 0], [0.27, 0.05], [0.2, 0.14], [0.11, 0.24], [0.13, 0.42], [0.2, 0.52]], [0, 0, 0], BRASS_DARK, 16, { smooth: 60 });
    for (let i = 0; i < 4; i += 1) a.tube([[0, -0.08, 0.2], [(i - 1.5) * 0.12, -0.24, 0.13], [(i - 1.5) * 0.16, -0.36, 0.02]], 0.05, BRASS, 7, { smooth: 80 });
    return a;
  },
  horn: () => {
    const a = new Carver(6206, 0);
    const bell = (inset: number): Vec[][] => Array.from({ length: 11 }, (_, row) => {
      const share = row / 10;
      const radius = 0.07 + share ** 2.6 * 0.85 - inset;
      return Array.from({ length: 25 }, (__, i): Vec => {
        const angle = (i / 24) * TAU;
        const petal = 1 + 0.05 * share ** 3 * Math.cos(angle * 8);
        return [Math.cos(angle) * radius * petal, -share * 1.25, Math.sin(angle) * radius * petal];
      });
    });
    a.sheet(bell(0), [0, -0.8, 0], (_, column) => ({ color: column % 3 === 0 ? BRASS_DARK : BRASS }), 50);
    a.sheet(bell(0.012), [0, -9, 0], (row) => ({ color: row < 3 ? HOLLOW : blend(THROAT, BRASS, row / 13) }), 50);
    a.tube([[0, 0.02, 0], [0, 0.28, -0.03], [0, 0.42, -0.2], [0, 0.4, -0.5]], 0.07, BRASS_DARK, 10, { smooth: 80 });
    return a;
  },
} satisfies Recipes;
