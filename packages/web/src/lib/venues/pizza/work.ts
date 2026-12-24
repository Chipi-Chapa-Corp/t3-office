import type { Carver } from "../../world/carver.ts";
import { blend, CHROME_CODE, type Vec } from "../../world/sculptor.ts";
import { any, IRON, OAK } from "../../world/shopJoinery.ts";
import { enlarged, GLOSSY } from "../kitchen/ingredients.ts";
import { MARBLE_STONE } from "./sizes.ts";

const TAU = Math.PI * 2;
const STEEL = 0xc3c9cc;
const FLOUR = 0xe6dfd0;
const RED = 0xb5382a;
const PAPER = 0xfaf3e2;
const CARD = 0xe2c79c;

const smear = (count: number, reach: (angle: number) => number): [number, number][] => Array.from({ length: count }, (_, i) => {
  const angle = (i / count) * TAU;
  return [Math.cos(angle) * reach(angle), Math.sin(angle) * reach(angle)];
});

const flour = (): Carver => {
  const a = enlarged(1691, 0);
  a.plate(smear(26, (angle) => 0.15 + 0.035 * Math.sin(angle * 3 + 1) + 0.018 * Math.sin(angle * 8)), 0.0012, [0, 0, 0], FLOUR);
  for (let i = 0; i < 24; i += 1) {
    const [angle, away] = [i * 2.4, 0.17 + a.random() ** 2 * 0.13];
    a.lathe([[0.003 + a.random() ** 2 * 0.011, 0], [0, 0.0016]], [Math.cos(angle) * away, Math.sin(angle) * away, 0], FLOUR, 6, { isOpen: true });
  }
  return a;
};

const handPrint = (): Carver => {
  const a = enlarged(1692, 0);
  a.plate(smear(22, (angle) => 0.092 + 0.012 * Math.sin(angle * 4 + 2) + 0.008 * Math.sin(angle * 7)), 0.0009, [0, 0.008, 0], FLOUR);
  const pressed = (at: readonly [number, number], long: number, wide: number, turn: number) => a.plate(smear(10, () => 1).map(([x, y]): [number, number] => [at[0] + Math.cos(turn) * x * wide - Math.sin(turn) * y * long, at[1] + Math.sin(turn) * x * wide + Math.cos(turn) * y * long]), 0.0004, [0, 0, 0.0009], MARBLE_STONE, 0, GLOSSY);
  pressed([0, -0.022], 0.026, 0.028, 0);
  for (const [i, long] of [0.021, 0.026, 0.024, 0.018].entries()) pressed([-0.027 + i * 0.018, 0.032 - Math.abs(i - 1.3) * 0.005], long, 0.0068, 0.22 - i * 0.15);
  pressed([0.042, -0.008], 0.02, 0.0075, -0.9);
  return a;
};

const scraper = (): Carver => {
  const a = enlarged(1693, 0.06);
  a.box([0.15, 0.1, 0.0022], [0, 0, 0.004], STEEL, 0, { code: CHROME_CODE });
  a.tube([[-0.072, 0.055, 0.012], [0, 0.057, 0.0125], [0.072, 0.055, 0.012]], 0.0125, OAK, 10, GLOSSY);
  for (const x of [-0.045, 0.045]) a.ball(0.0035, [x, 0.055, 0.0245], STEEL, 1, { code: CHROME_CODE });
  a.box([0.05, 0.03, 0.006], [0.02, -0.034, 0.008], 0xf6ead0, 0.002);
  return a;
};

const grater = (): Carver => {
  const a = enlarged(1694, 0.12);
  const [wide, tall] = [0.1, 0.2];
  a.box([wide, 0.075, tall], [0, 0, tall / 2], STEEL, 0.003, { taper: 0.72, code: CHROME_CODE });
  for (const z of [0.006, tall - 0.004]) a.box([z < 0.1 ? wide + 0.004 : wide * 0.75, z < 0.1 ? 0.079 : 0.058, 0.01], [0, 0, z], 0x9aa2a6, 0.002, { code: CHROME_CODE });
  for (let line = 0; line < 8; line += 1) for (let i = 0; i < 4; i += 1) {
    const [z, share] = [0.03 + line * 0.02, 1 - (0.28 * (0.03 + line * 0.02)) / tall];
    a.quad(0.01, 0.006, [(i - 1.5 + (line % 2) * 0.4) * 0.018 * share, -0.0375 * share - 0.0012, z], 0x4a4f54, { turn: [-0.05, 0, 0] });
  }
  a.tube([[-0.03, 0, tall], [-0.03, 0, tall + 0.03], [-0.02, 0, tall + 0.042], [0.02, 0, tall + 0.042], [0.03, 0, tall + 0.03], [0.03, 0, tall]], 0.0065, RED, 8, GLOSSY);
  for (let i = 0; i < 13; i += 1) {
    const [angle, away] = [i * 2.4, 0.045 + a.random() * 0.075];
    a.box([0.022, 0.0035, 0.0035], [Math.cos(angle) * away - 0.02, Math.sin(angle) * away * 0.7 - 0.05, 0.003 + a.random() * 0.006], any(a, [0xf6dc94, 0xf1cf78]), 0, { turn: [0, 0, a.random() * 3] });
  }
  return a;
};

const cloth = (): Carver => {
  const a = enlarged(1695, 0.12);
  const [across, along] = [15, 9];
  const rows = Array.from({ length: along }, (_, line) => Array.from({ length: across }, (__, i): Vec => {
    const [u, v] = [i / (across - 1) - 0.5, line / (along - 1) - 0.5];
    const fold = Math.sin(u * 17 + v * 5) * 0.5 + Math.sin(v * 13 - u * 6 + 1) * 0.5;
    return [u * 0.3 + 0.022 * Math.sin(v * 9), v * 0.2 + 0.02 * Math.sin(u * 8 + 1), Math.max(0.004, 0.021 + 0.015 * fold * (1 - 1.2 * Math.max(Math.abs(u), Math.abs(v)))) + 0.002];
  }));
  a.sheet(rows, [0, 0, -1000], (_, column) => ({ color: column === 1 || column === 3 || column === 10 || column === 12 ? RED : blend(0xb9cbb8, 0x9fb7a2, a.random() * 0.6) }), 80);
  return a;
};

const orderPad = (): Carver => {
  const a = enlarged(1696, 0.06);
  const [wide, long] = [0.11, 0.17];
  a.box([wide, long, 0.012], [0, 0, 0.006], 0xd9c7a0, 0.001);
  for (let i = 0; i < 4; i += 1) a.box([wide - 0.002, long - 0.004, 0.0012], [0.0006 * (i % 2), 0, 0.0128 + i * 0.0014], PAPER, 0, { turn: [0, 0, (i - 1.5) * 0.012] });
  const upright: Vec = [-Math.PI / 2, 0, 0];
  for (const [i, line] of ["2 SALAME", "1 OLIVE", "1 FUNGHI"].entries()) a.write(line, 0.0115, [0, 0.036 - i * 0.026, 0.0188], i === 0 ? 0x8a8a92 : 0x3a3f66, upright, 0.0009);
  a.box([0.082, 0.0014, 0.0006], [0, 0.036, 0.0192], RED, 0, { turn: [0, 0, 0.04] });
  for (let i = 0; i < 6; i += 1) a.ring(0.0062, 0.0012, [-0.04 + i * 0.016, long / 2 - 0.004, 0.012], IRON, 7, 3, [0, Math.PI / 2, 0]);
  a.at([0.085, -0.01, 0.0045], [Math.PI / 2, 0, 0.25], () => {
    a.lathe([[0.0042, -0.07], [0.0042, 0.05]], [0, 0, 0], 0x2f5a4c, 6, { isOpen: true });
    a.lathe([[0.0042, 0.05], [0.0012, 0.064], [0, 0.068]], [0, 0, 0], 0xe2bd84, 6, { isOpen: true });
    a.lathe([[0, -0.078], [0.0044, -0.077], [0.0044, -0.07]], [0, 0, 0], 0xe08a8a, 8, { isOpen: true });
  });
  return a;
};

const openBox = (): Carver => {
  const a = enlarged(1697, 0.15);
  const [wide, tall] = [0.36, 0.036];
  a.box([wide, wide, 0.003], [0, 0, 0.0015], CARD);
  for (const side of [-1, 1]) {
    a.box([0.003, wide, tall], [(side * wide) / 2, 0, tall / 2], blend(CARD, 0xb08a58, 0.25));
    a.box([wide, 0.003, tall], [0, (side * wide) / 2, tall / 2], blend(CARD, 0xb08a58, 0.12));
  }
  a.plate(smear(20, (angle) => 0.168 + 0.008 * Math.sin(angle * 9)), 0.0008, [0, 0, 0.003], PAPER);
  for (const [x, y, size] of [[0.06, 0.05, 0.022], [0.1, 0.02, 0.012], [0.03, 0.1, 0.009]] as const) a.plate(smear(9, () => size), 0.0003, [x, y, 0.0038], 0xe6cf9a);
  a.at([0, wide / 2, tall], [1.2, 0, 0], () => {
    a.box([wide, wide, 0.003], [0, wide / 2, 0], CARD);
    for (const side of [-1, 1]) a.box([0.003, wide - 0.02, 0.03], [(side * wide) / 2, wide / 2, 0.015], blend(CARD, 0xb08a58, 0.25));
    a.box([wide, 0.003, 0.03], [0, wide, 0.015], blend(CARD, 0xb08a58, 0.12));
  });
  return a;
};

export const WORK = { flour, hand_print: handPrint, scraper, grater, cloth, order_pad: orderPad, open_box: openBox } as const;
