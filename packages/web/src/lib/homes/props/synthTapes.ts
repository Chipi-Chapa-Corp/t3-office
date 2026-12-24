import type { Carver } from "../../world/carver.ts";
import { along, any, CREAM, OAK, SIDES } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";
import { TAPES } from "./sizes.ts";

const CASES = [0x23262f, 0xe9e2d2, 0xd9486e, 0x40a89a, 0xf4c430, 0x3f86b8, 0xf08a3c, 0x2f3a52] as const;
const LABELS = [CREAM, 0xf4c430, 0xe59aa0, 0x9fd6cc] as const;
const INK = 0x14161c;

function shelf(a: Carver): void {
  const { wide, rows, row, tall } = TAPES;
  const [high, pitch] = [rows * tall, wide / row];
  a.box([wide + 0.04, 0.012, high + 0.03], [0, -0.006, high / 2], INK);
  for (const x of SIDES) a.box([0.02, 0.09, high + 0.04], [x * (wide / 2 + 0.014), -0.045, high / 2], OAK, 0.003);
  for (let i = 0; i <= rows; i += 1) a.box([wide + 0.01, 0.09, 0.014], [0, -0.045, i * tall], OAK, 0.002);
  a.box([wide, 0.06, high], [0, -0.032, high / 2], INK);
  for (let i = 0; i < rows; i += 1) along(row, wide, (x) => {
    if (a.random() < 0.07) return;
    const [out, z, tilt] = [-0.072 - a.random() * 0.006, i * tall + 0.063, a.random() < 0.08 ? 0.09 : 0];
    a.at([x, out, z], [0, tilt, 0], () => {
      a.quad(pitch * 0.86, 0.106, [0, 0, 0], any(a, CASES));
      a.quad(pitch * 0.5, 0.075, [0, -0.0008, 0], any(a, LABELS));
    });
  });
}

function tape(a: Carver): void {
  a.box([0.022, 0.066, 0.106], [0, 0.033, 0], 0xd9486e, 0.002);
  a.quad(0.014, 0.075, [0, -0.0005, 0], CREAM);
}

function poster(a: Carver, title: string, line: string, paper: number, ink: number, wave: (t: number) => number): void {
  const [w, h] = [0.44, 0.62];
  a.box([w, 0.004, h], [0, -0.002, 0], paper);
  for (let k = 0; k < 7; k += 1) {
    const [z, tall] = [0.17 - k * 0.045, 0.05 + 0.012 * k];
    const at = (i: number): readonly [number, number, number] => [-0.18 + i * 0.018, -0.0055, z + wave(i / 20 + k * 0.03) * tall * Math.exp(-(((i - 10) / 5.3) ** 2))];
    for (let i = 0; i < 20; i += 1) {
      const [from, to] = [at(i), at(i + 1)];
      a.quad(Math.hypot(to[0] - from[0], to[2] - from[2]) + 0.001, 0.005, [(from[0] + to[0]) / 2, from[1], (from[2] + to[2]) / 2], ink, { turn: [0, -Math.atan2(to[2] - from[2], to[0] - from[0]), 0] });
    }
  }
  a.print(title, 0.11, [0, -0.005, 0.24], ink, [0, 0, 0], 0.001);
  a.print(line, 0.05, [0, -0.005, -0.245], ink, [0, 0, 0], 0.001);
  for (const x of SIDES) for (const z of SIDES) a.box([0.05, 0.002, 0.022], [x * (w / 2 - 0.012), -0.005, z * (h / 2 - 0.008)], 0xe8dfc8, 0, { turn: [0, x * z * 0.7, 0] });
}

export const SYNTH_TAPES: Recipes = {
  synth_tapes: made(81, shelf, 0.1),
  synth_tape: made(82, tape, 0),
  synth_poster_0: made(83, (a) => poster(a, "JUNO", "PLAYS ALONE", 0xf4c430, INK, (t) => Math.sin(t * 19)), 0),
  synth_poster_1: made(84, (a) => poster(a, "MAINS", "TWO SETS", 0x2a1f4a, 0xff7ab0, (t) => 1.6 * Math.abs(((t * 4) % 1) - 0.5) - 0.4), 0),
};
