import type { Carver } from "../../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU } from "../../world/shopJoinery.ts";
import { IRON, IRON_WORN, KERB, MIST, MIST_DEEP, OAK, ROCK, ROCK_DARK, RUST, SETT, SETT_WORN, SHADE } from "./colours.ts";
import type { Tower } from "./shadows.ts";
import { MOON } from "./townPlan.ts";

const SETT_SIZE = 0.56;
const EDGE = 0.36;
const LOOPS = [[0.3, 0.985], [1, 0.99], [2.2, 0.86], [4, 0.7], [6.4, 0.42], [9, 0.2], [11.5, 0.02]] as const;
const FACES = 20;

export const isle = (wide: number, deep: number) => (a: Carver): void => {
  const [across, back] = [wide - EDGE * 2, deep - EDGE * 2];
  const [columns, rows] = [Math.round(across / SETT_SIZE), Math.round(back / SETT_SIZE)];
  a.box([across, back, 0.1], [0, 0, -0.1], ROCK_DARK);
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < columns; i += 1) {
    const [x, y] = [((i + 0.5) / columns - 0.5) * across, ((j + 0.5) / rows - 0.5) * back];
    const wear = Math.exp(-(((x + Math.sin(y * 0.7) * 0.9) / 1.3) ** 2));
    const isSunk = a.random() < 0.05;
    a.box([across / columns - 0.035, back / rows - 0.035, 0.08], [x, y, -0.045 - (isSunk ? 0.03 : a.random() * 0.016)], blend(blend(SETT, ROCK, a.random() * 0.7), SETT_WORN, wear * (0.4 + a.random() * 0.5)));
  }
  for (const side of SIDES) {
    for (let i = 0; i < 9; i += 1) a.box([wide / 9 - 0.02, EDGE, 0.34], [((i + 0.5) / 9 - 0.5) * wide, side * (deep - EDGE) * 0.5, -0.17], blend(KERB, SETT, a.random() * 0.7), 0.03);
    for (let i = 0; i < 8; i += 1) a.box([EDGE, back / 8 - 0.02, 0.34], [side * (wide - EDGE) * 0.5, ((i + 0.5) / 8 - 0.5) * back, -0.17], blend(KERB, SETT, a.random() * 0.7), 0.03);
  }
  const jut = Array.from({ length: FACES }, () => LOOPS.map(() => 0.86 + a.random() * 0.22));
  a.sheet(LOOPS.map(([down, share], row) => Array.from({ length: FACES + 1 }, (_, i): Vec => {
    const angle = (i / FACES) * TAU;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const square = 1 / Math.max(Math.abs(c), Math.abs(s));
    const out = share * (row < 2 ? square : square ** 0.4) * (row === 0 ? 1 : jut[i % FACES]![row]!);
    return [(c * out * wide) / 2, (s * out * deep) / 2, -down];
  })), [0, 0, -4], (row, column) => ({ color: blend(ROCK, ROCK_DARK, Math.min(1, row * 0.15 + ((column * 7 + row * 3) % 5) * 0.1)) }), 20);
  for (let i = 0; i < 7; i += 1) {
    const [angle, down] = [a.random() * TAU, 1.5 + a.random() * 2.5];
    const [x, y] = [Math.cos(angle) * wide * 0.44, Math.sin(angle) * deep * 0.44];
    a.tube([[x, y, -0.5], [x * 1.03, y * 1.03, -0.5 - down * 0.5], [x * 0.98, y * 1.01, -0.5 - down]], 0.035 + a.random() * 0.03, OAK, 5);
  }
};

export const wedge = ({ round, high }: Tower) => (a: Carver): void => {
  const far = (round * MOON.high) / (MOON.high - high);
  a.plate([[-far, -1], [far, -1], [round, 0], [-round, 0]], 0.012, [0, 0, 0], SHADE);
};

const CELLS = 40;
export function mist(a: Carver): void {
  const swell = (x: number, y: number): number => Math.sin(x * 0.31 + Math.sin(y * 0.22) * 1.7) * Math.cos(y * 0.27 + Math.sin(x * 0.17) * 1.4);
  const rows = Array.from({ length: CELLS + 1 }, (_, j) => Array.from({ length: CELLS + 1 }, (_, i): Vec => [(i / CELLS - 0.5) * 60, (j / CELLS - 0.5) * 60, swell(i, j) * 0.4]));
  a.sheet(rows, [0, 0, -50], (j, i) => ({ color: blend(MIST_DEEP, MIST, 0.8 + swell(i + 0.5, j + 0.5) * 0.07), code: GLOW_CODE }), 180);
}

const HALF_LINE = 10.6;
const sag = (x: number): number => -0.09 * Math.max(0, Math.abs(x) - 7.2) ** 2.1;
export function line(a: Carver): void {
  for (let i = 0; i < 27; i += 1) {
    const x = (i - 13) * 0.72;
    a.at([x, 0, sag(x) + 0.05], [a.random() * 0.03, Math.sign(-x) * Math.min(0.5, Math.max(0, Math.abs(x) - 7.2) * 0.17), (a.random() - 0.5) * 0.07], () => {
      a.box([0.24, 2.1, 0.12], [0, 0, 0], blend(OAK, SHADE, a.random() * 0.5), 0.018);
      for (const side of SIDES) a.box([0.17, 0.2, 0.03], [0, side * 0.72, 0.075], RUST, 0.006);
    });
  }
  const along = Array.from({ length: 19 }, (_, i) => (i / 9 - 1) * HALF_LINE);
  for (const side of SIDES) for (const [thick, up, color] of [[0.042, 0.23, IRON_WORN], [0.03, 0.16, IRON]] as const) {
    a.tube(along.map((x): Vec => [x, side * 0.72, sag(x) + up]), thick, color, 6, { smooth: 60 });
  }
}
