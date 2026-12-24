import type { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { IRON, LIT, SIDES, STEEL, UP } from "../shopJoinery.ts";
import { curved, GLOSSY, INK, PAPER, POLISHED } from "./fittings.ts";

const SHELL = 0x3a4048;
const KEY = 0xe9e3d3;
const COMMANDS = [0xc8523f, 0xe0a83c, 0x4f9a6a] as const;
const SCREEN = 0xbfe0d8;
const LEAN: Vec = [-0.3, 0, 0];

function drawer(a: Carver): void {
  for (const s of SIDES) for (const y of [-0.11, 0.13]) a.cylinder(0.012, 0.012, [s * 0.15, y, 0.991], 0x191b1f, 0.002, 10);
  a.box([0.356, 0.28, 0.074], [0, 0.026, 1.038], blend(SHELL, INK, 0.5), 0.004);
  a.box([0.36, 0.3, 0.012], [0, 0.02, 1.077], SHELL, 0.005, GLOSSY);
  a.box([0.34, 0.014, 0.062], [0, -0.121, 1.036], SHELL, 0.005, GLOSSY);
  a.box([0.12, 0.012, 0.012], [0, -0.13, 1.053], STEEL, 0.005, POLISHED);
  a.cylinder(0.0085, 0.006, [0.12, -0.127, 1.034], STEEL, 0.0015, 12, { ...POLISHED, turn: [UP, 0, 0] });
  a.box([0.002, 0.002, 0.009], [0.12, -0.1335, 1.034], IRON);
  a.box([0.05, 0.002, 0.014], [-0.12, -0.1285, 1.024], STEEL, 0, POLISHED);
}

function keys(a: Carver): void {
  a.at([0, -0.045, 1.103], [0.2, 0, 0], () => {
    a.box([0.336, 0.168, 0.036], [0, 0, -0.008], SHELL, 0.009, GLOSSY);
    a.box([0.2, 0.128, 0.003], [-0.052, 0, 0.0105], IRON);
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 5; column += 1) a.box([0.032, 0.025, 0.011], [-0.13 + column * 0.039, 0.045 - row * 0.03, 0.016], column === 4 ? blend(KEY, IRON, 0.25) : KEY, 0.003);
      if (row < 3) a.box([0.066, row === 2 ? 0.055 : 0.025, 0.012], [0.112, 0.045 - (row === 2 ? 2.5 : row) * 0.03, 0.016], COMMANDS[row]!, 0.004);
    }
  });
}

function receipt(a: Carver): void {
  a.box([0.12, 0.09, 0.052], [-0.106, 0.105, 1.108], SHELL, 0.01, GLOSSY);
  a.cylinder(0.026, 0.074, [-0.143, 0.105, 1.139], PAPER, 0.002, 16, { turn: [0, UP, 0] });
  const strip = curved([[0, 0.086, 1.133], [0, 0.081, 1.165], [0, 0.066, 1.196], [0, 0.036, 1.211]], 3);
  const [left, right] = [-0.142, -0.07].map((x) => strip.map(([, y, z]): Vec => [x, y, z]));
  a.sheet([left!, right!], [-0.106, 0.2, 1.1], () => ({ color: PAPER }), 80);
  for (const [i, wide] of [0.044, 0.05, 0.036, 0.048].entries()) {
    const [, y, z] = strip[2 + i]!;
    a.box([wide, 0.0025, 0.0035], [-0.106 - (0.05 - wide) / 2, y - 0.0012, z], INK, 0, { turn: [-0.5, 0, 0] });
  }
}

function display(a: Carver): void {
  a.box([0.05, 0.03, 0.11], [0.075, 0.13, 1.13], SHELL, 0.008, GLOSSY);
  a.at([0.045, 0.1, 1.245], LEAN, () => {
    a.box([0.27, 0.024, 0.185], [0, 0, 0], SHELL, 0.01, GLOSSY);
    a.box([0.248, 0.004, 0.16], [0, -0.0115, 0.002], 0x14171b, 0.0015);
    a.quad(0.232, 0.144, [0, -0.0145, 0.002], SCREEN, LIT);
    a.quad(0.232, 0.026, [0, -0.0165, 0.061], 0x3f7f78, LIT);
    a.print("7.40", 0.04, [0.045, -0.0165, 0.012], 0x1f3a38, [0, 0, 0], 0.003);
    for (const [i, wide] of [0.07, 0.054, 0.062].entries()) a.quad(wide, 0.007, [-0.1 + wide / 2, -0.0165, 0.032 - i * 0.02], 0x5f8f88);
    for (const [i, tone] of COMMANDS.entries()) a.quad(0.066, 0.026, [-0.075 + i * 0.075, -0.0165, -0.05], tone, LIT);
  });
}

function reader(a: Carver): void {
  a.at([0.235, -0.09, 0.993], [0.12, 0, -0.2], () => {
    a.box([0.074, 0.145, 0.026], [0, 0, 0.022], IRON, 0.01, GLOSSY);
    a.box([0.056, 0.046, 0.002], [0, 0.038, 0.0355], SCREEN, 0, LIT);
    for (let i = 0; i < 12; i += 1) a.box([0.014, 0.011, 0.005], [(i % 3 - 1) * 0.019, 0.002 - Math.floor(i / 3) * 0.0155, 0.036], i > 8 ? COMMANDS[i - 9]! : KEY, 0.0015);
    a.box([0.048, 0.05, 0.0025], [0.004, -0.085, 0.02], 0xd8a24a, 0.0005);
  });
  a.tube(curved([[0.248, -0.02, 1.01], [0.262, 0.03, 0.997], [0.225, 0.075, 0.998], [0.25, 0.12, 0.998], [0.17, 0.15, 1.012]], 4), 0.004, 0x191b1f, 6);
}

export function till(a: Carver, x: number): void {
  a.closeUp(() => a.at([x, 0, 0], [0, 0, 0], () => {
    drawer(a);
    keys(a);
    receipt(a);
    display(a);
    reader(a);
  }), () => {
    a.box([0.36, 0.3, 0.14], [x, 0.02, 1.06], IRON, 0.02);
    a.box([0.3, 0.04, 0.2], [x, 0.1, 1.24], IRON, 0.015, { turn: LEAN });
    a.box([0.25, 0.01, 0.15], [x, 0.075, 1.24], SCREEN, 0, { turn: LEAN, glow: true });
  });
}
