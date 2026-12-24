import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { daisy } from "./flowers.ts";

const [OAK, OAK_DARK, MOUNT, PAPER, INK, ROOT, BRASS] = [0x9a6b41, 0x75492a, 0xf4eddd, 0xefe2c4, 0x5d4a3a, 0xa98a5c, 0xc9a053];
const [GREEN, PALE, SILVER, SAGE] = [0x55794a, 0x86a562, 0x7f9f94, 0xa6bdb0];
const UPRIGHT = Math.PI / 2;
const [WIDE, HIGH] = [1.36, 0.52];

function blade(a: Carver, [x, y]: readonly [number, number], turn: number, long: number, wide: number, color: number, layer = 1): void {
  const outline = [[0, 0], [0.42, 0.22], [0.5, 0.48], [0.32, 0.78], [0, 1], [-0.32, 0.78], [-0.5, 0.48], [-0.42, 0.22]] as const;
  a.at([x, y, 0], [0, 0, turn], () => a.plate(outline.map(([across, along]) => [across * wide, along * long] as const), 0.0015 + layer * 0.0014, [0, 0, 0], color));
}

const line = (a: Carver, points: readonly (readonly [number, number])[], thick: number, color: number): void => a.tube(points.map(([x, y]): Vec => [x, y, 0.001]), thick, color, 5);

function roots(a: Carver, [x, y]: readonly [number, number], spread: number): void {
  for (let i = -2; i <= 2; i += 1) line(a, [[x + i * spread * 0.18, y], [x + i * spread * 0.34, y - spread * 0.5], [x + i * spread * 0.3 + spread * 0.12, y - spread * (1.05 - Math.abs(i) * 0.14)]], 0.0014, ROOT);
}

const SPECIMENS: readonly (readonly [name: string, draw: (a: Carver) => void])[] = [
  ["TULIPA", (a) => {
    roots(a, [0, -0.128], 0.045);
    blade(a, [0, -0.134], 0, 0.056, 0.05, 0xb07a48, 2);
    line(a, [[0, -0.085], [0.004, 0], [0, 0.09]], 0.0032, PALE);
    blade(a, [-0.004, -0.09], 0.24, 0.17, 0.03, GREEN);
    blade(a, [0.006, -0.088], -0.34, 0.15, 0.028, PALE);
    for (const [turn, layer] of [[0.36, 1], [-0.36, 1], [0, 2]] as const) blade(a, [0, 0.086], turn, 0.072, 0.036, layer === 2 ? 0xd9574c : 0xb8403c, layer);
  }],
  ["BELLIS", (a) => {
    roots(a, [0, -0.118], 0.05);
    for (const [x, high, lean] of [[-0.034, 0.03, 0.02], [0.03, 0.098, -0.012]] as const) {
      line(a, [[0, -0.115], [x * 0.7 + lean, (high - 0.115) / 2], [x, high]], 0.0024, PALE);
      a.at([x, high, 0.002], [0, 0, 0], () => daisy(0xfdfaf0).draw(a, x * 9));
    }
    for (let i = 0; i < 5; i += 1) blade(a, [0, -0.112], (i - 2) * 0.62, 0.062, 0.024, i % 2 ? GREEN : PALE, 1 + (i % 2));
  }],
  ["FILIX", (a) => {
    line(a, [[0, -0.15], [0.006, 0], [-0.004, 0.13]], 0.0024, 0x7a5a38);
    for (let i = 0; i < 11; i += 1) for (const side of [-1, 1]) {
      const share = i / 10;
      blade(a, [0.004 * Math.sin(share * 3), -0.09 + share * 0.215], side * (-1.18 + share * 0.45), 0.072 * Math.sin(0.55 + share * 2.3) + 0.006, 0.0165, i % 2 ? GREEN : blend(GREEN, PALE, 0.5));
    }
  }],
  ["EUCALYPTUS", (a) => {
    line(a, [[0.012, -0.15], [-0.004, -0.02], [0.01, 0.135]], 0.0026, 0x8a6248);
    for (let i = 0; i < 8; i += 1) for (const side of [-1, 1]) blade(a, [0.004, -0.115 + i * 0.032], side * (-1.25 + i * 0.05), 0.05 - i * 0.0032, 0.044 - i * 0.003, (i + side) % 2 ? SILVER : SAGE, 1 + (i % 2));
  }],
  ["BULBUS", (a) => {
    roots(a, [0, -0.072], 0.07);
    for (let i = 0; i < 4; i += 1) a.box([0.036 - i * 0.004, 0.0075, 0.006], [0, -0.031 - i * 0.0105, 0.003], i % 2 ? blend(BRASS, 0x5a4220, 0.3) : BRASS, 0.0015);
    const glass = [[0.018, -0.026], [0.021, -0.008], [0.041, 0.028], [0.049, 0.062], [0.041, 0.094], [0.022, 0.113], [0, 0.118]] as const;
    a.plate([...glass, ...glass.slice(0, -1).toReversed().map(([x, y]) => [-x, y] as const)], 0.003, [0, 0, 0], 0xf7dc86, 0.001);
    line(a, [[-0.009, -0.02], [-0.017, 0.045], [-0.008, 0.062], [0, 0.044], [0.008, 0.062], [0.017, 0.045], [0.009, -0.02]], 0.0026, 0xc27a2e);
    for (const side of [-1, 1]) blade(a, [side * 0.017, -0.02], side * -1.0, 0.062, 0.022, side < 0 ? GREEN : PALE);
  }],
];

export function botanicalPrint(): Carver {
  const a = new Carver(905, 0.12);
  a.box([WIDE - 0.02, 0.014, HIGH - 0.02], [0, -0.007, 0], OAK_DARK);
  for (const side of [-1, 1]) {
    a.box([WIDE, 0.028, 0.032], [0, -0.016, side * (HIGH / 2 - 0.016)], OAK, 0.006);
    a.box([0.032, 0.028, HIGH - 0.062], [side * (WIDE / 2 - 0.016), -0.016, 0], OAK, 0.006);
  }
  a.box([WIDE - 0.06, 0.004, HIGH - 0.06], [0, -0.016, 0], MOUNT);
  const step = (WIDE - 0.1) / SPECIMENS.length;
  for (const [i, [name, draw]] of SPECIMENS.entries()) {
    const x = (i - (SPECIMENS.length - 1) / 2) * step;
    a.box([step - 0.03, 0.004, HIGH - 0.115], [x, -0.0185, 0], PAPER);
    a.at([x, -0.0205, 0.022], [UPRIGHT, 0, 0], () => draw(a));
    a.write(name, 0.0155, [x, -0.0215, -0.177], INK, [0, 0, 0], 0.0011);
  }
  return a;
}
