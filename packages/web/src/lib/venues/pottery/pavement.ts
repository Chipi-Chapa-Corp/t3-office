import { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, LEAVES, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { type Clay, heightOf, innerRadius, radiusAt } from "./clay.ts";
import { bolt, pillow, printLines, RED } from "./furniture.ts";
import { CLAY_TONES, GLAZES } from "./glazes.ts";
import { INK, KRAFT, SAGE, TWINE } from "./palette.ts";
import { formOf } from "./potter.ts";

const LACQUER = 230;
const RACK = { width: 0.5, depth: 0.27, high: 1.62, boards: [0.16, 0.54, 0.92, 1.3] } as const;
const SIGN = { width: 0.82, height: 1.06, up: 1.02, planks: 4 } as const;
const PAIL = { foot: 0.115, rim: 0.15, high: 0.26, at: [-0.2, -0.22, 0] } as const;
const PROFILE = 12;

const levels = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);

function pot(a: Carver, [x, y, z]: Vec, clay: Clay, glaze: number, grown: number): void {
  const [tall, { fired, thin }] = [heightOf(clay) * grown, GLAZES[glaze]!];
  const outside = levels(PROFILE).map((level) => [radiusAt(clay, level) * grown, level * tall] as const);
  const rim = innerRadius(radiusAt(clay, 1), 1) * grown;
  a.lathe(outside.slice(0, 2), [x, y, z], CLAY_TONES.fired, 20, { smooth: 60, isOpen: true });
  a.lathe(outside.slice(1), [x, y, z], fired, 20, { code: LACQUER, smooth: 60, isOpen: true });
  a.lathe([[radiusAt(clay, 1) * grown, tall], [(rim + radiusAt(clay, 1) * grown) / 2, tall + 0.004], [rim, tall], [rim * 0.94, tall * 0.7], [0, tall * 0.68]], [x, y, z], thin, 20, { code: LACQUER, smooth: 60, isOpen: true });
}

function potRack(): Carver {
  const a = new Carver(4301, 0.5);
  const { width, depth, high, boards } = RACK;
  const middle = -depth / 2 - 0.062;
  for (const x of SIDES) {
    for (const y of SIDES) a.box([0.036, 0.036, high], [x * (width / 2), middle + y * (depth / 2 - 0.018), high / 2], OAK, 0.005);
    a.box([0.03, depth, 0.03], [x * (width / 2), middle, high - 0.05], WALNUT, 0.004);
    for (const z of boards) {
      a.box([0.028, depth - 0.02, 0.034], [x * (width / 2 - 0.004), middle, z - 0.038], WALNUT, 0.004);
      bolt(a, 0.008, 0.005, [x * (width / 2 + 0.018), middle - depth / 2 + 0.018, z - 0.038], [0, x * UP, 0]);
    }
  }
  for (const z of boards) for (const y of [-1, 0, 1]) a.box([width + 0.05, depth / 3 - 0.008, 0.02], [0, middle + y * (depth / 3), z - 0.01], blend(OAK, CREAM, a.random() * 0.35), 0.003);
  for (const turn of SIDES) a.tube([[turn * (width / 2), -0.07, 0.2], [-turn * (width / 2), -0.07, high - 0.1]], 0.005, STEEL, 5);
  for (const [row, z] of boards.entries()) for (const [i, x] of [-0.122, 0.122].entries()) {
    const nth = row * 2 + i;
    if (nth === 7) continue;
    pot(a, [x + a.random() * 0.016, middle + (a.random() - 0.5) * 0.05, z], formOf(nth * 7 + 2), (nth * 5 + row) % GLAZES.length, 0.96 - ((row + i) % 2) * 0.1);
  }
  const top = boards[3];
  a.lathe([[0.05, 0], [0.066, 0.03], [0.07, 0.1], [0.078, 0.112], [0.066, 0.112], [0.062, 0.09], [0, 0.088]], [0.12, middle, top], CLAY_TONES.fired, 20, { smooth: 40, isOpen: true });
  for (let i = 0; i < 15; i += 1) {
    const [turn, out] = [i * 2.4, 0.03 + (i % 5) * 0.012];
    a.ball(0.03, [0.12 + Math.cos(turn) * out, middle + Math.sin(turn) * out, top + 0.13 + ((i * 7) % 5) * 0.016], LEAVES[i % LEAVES.length]!, 1, { stretch: [1, 0.7, 0.45] });
  }
  for (const [row, z] of boards.entries()) {
    const x = [-0.12, 0.1, -0.02, -0.1][row]!;
    a.box([0.09, 0.003, 0.046], [x, middle - depth / 2 - 0.004, z - 0.02], CREAM, 0.001, { turn: [0, 0.05 * (row - 1.5), 0] });
    a.print(["8", "12", "5", "20"][row]!, 0.026, [x, middle - depth / 2 - 0.0064, z - 0.02], INK, [0, 0.05 * (row - 1.5), 0], 0.004);
  }
  return a;
}

function paintedPot(a: Carver, [x, y, z]: Vec, clay: Clay, grown: number): void {
  const tall = heightOf(clay) * grown;
  const { fired, thin } = GLAZES[1];
  const rows = levels(PROFILE).map((level) => SIDES.map((side): Vec => [x + side * radiusAt(clay, level) * grown, y, z + level * tall]));
  a.sheet(rows, [x, y + 1, z + tall / 2], (row) => ({ color: row < 2 ? CLAY_TONES.fired : row === 7 || row === 9 ? thin : fired }), 60);
  a.tube([[x - radiusAt(clay, 0.6) * grown * 0.6, y - 0.001, z + tall * 0.42], [x - radiusAt(clay, 0.7) * grown * 0.62, y - 0.001, z + tall * 0.72]], 0.004, 0xffffff, 4);
}

function paintedSign(): Carver {
  const a = new Carver(4302, 0.3);
  const { width, height, up, planks } = SIGN;
  const middle = up + height / 2;
  for (let i = 0; i < planks; i += 1) {
    const [x, uneven] = [((i + 0.5) / planks - 0.5) * width, (a.random() - 0.5) * 0.05];
    a.box([width / planks - 0.005, 0.022, height + uneven], [x, -0.045, middle], blend(CREAM, 0xe0c79c, a.random() * 0.5), 0.004);
    for (const z of [up + 0.13, up + height - 0.13]) bolt(a, 0.009, 0.004, [x, -0.056, z], [UP, 0, 0]);
  }
  for (const z of [up + 0.13, up + height - 0.13]) a.box([width + 0.03, 0.034, 0.06], [0, -0.017, z], SAGE, 0.005);
  const face = -0.058;
  a.print("THROW", 0.15, [0, face, up + height - 0.2], SAGE, [0, -0.04, 0], 0.026);
  a.print("YOUR OWN", 0.095, [0.01, face, up + 0.2], RED, [0, 0.03, 0], 0.017);
  paintedPot(a, [0, face, up + 0.33], formOf(1), 1.7);
  for (const side of SIDES) for (const [i, z] of [0.4, 0.52, 0.64].entries()) a.box([0.1 - i * 0.02, 0.002, 0.012], [side * 0.31, face, up + z], [RED, GLAZES[5].fired, SAGE][i]!, 0, { turn: [0, side * 0.35, 0] });
  return a;
}

function clayByTheDoor(): Carver {
  const a = new Carver(4303, 0.4);
  const { foot, rim, high, at } = PAIL;
  a.lathe([[0, 0.012], [foot - 0.006, 0.012], [foot, 0], [foot + 0.004, 0.008], [rim, high - 0.012], [rim + 0.008, high - 0.006], [rim + 0.006, high], [rim - 0.004, high - 0.004], [rim - 0.012, high * 0.7]], at, STEEL, 28, { smooth: 40, isOpen: true });
  for (const share of [0.3, 0.72]) a.ring(foot + (rim - foot) * share + 0.004, 0.0035, [at[0], at[1], high * share], blend(STEEL, IRON, 0.3), 28, 5);
  a.lathe([[rim - 0.014, high * 0.76], [0.11, high * 0.94], [0.07, high * 1.1], [0.03, high * 1.17], [0, high * 1.18]], at, CLAY_TONES.wet, 18, { code: LACQUER, smooth: 70, isOpen: true });
  for (const [turn, long] of [[0.4, 0.07], [0.75, 0.085], [1.1, 0.075]] as const) a.tube([[at[0] - 0.02 + Math.cos(turn) * 0.03, at[1] - 0.05 + Math.sin(turn) * 0.02, high * 1.1], [at[0] - 0.02 + Math.cos(turn) * long, at[1] - 0.05 - 0.01, high * 1.02]], 0.007, blend(CLAY_TONES.wet, INK, 0.25), 5);
  const bail = Array.from({ length: 13 }, (_, i): Vec => {
    const turn = (i / 12) * Math.PI;
    return [at[0] + Math.cos(turn) * rim, at[1] - Math.sin(turn) * rim * 0.96 - 0.004, high - 0.03 - Math.sin(turn) * 0.09];
  });
  a.tube(bail, 0.0045, IRON, 6);
  a.tube(bail.slice(5, 8), 0.012, WALNUT, 8);
  for (const side of SIDES) a.box([0.012, 0.034, 0.04], [at[0] + side * (rim + 0.003), at[1], high - 0.03], IRON, 0.003);
  a.tube([[at[0] + 0.1, at[1] - 0.13, high + 0.004], [at[0] + 0.14, at[1] - 0.16, high * 0.6], [at[0] + 0.12, at[1] - 0.15, high * 0.32]], 0.0016, BRASS, 4);
  a.cylinder(0.009, 0.075, [at[0] + 0.12, at[1] - 0.15, high * 0.05], OAK, 0.003, 10);
  a.at([0.2, -0.17, 0.21], [-0.24, 0, 0.12], () => {
    pillow(a, [0.34, 0.42, 0.13], [0, 0, 0], KRAFT, UP);
    a.print("CLAY", 0.085, [0, -0.074, 0.04], RED, [0, 0, 0], 0.014);
    printLines(a, 0.18, 0.05, [0, -0.074, -0.07], [0, 0, 0], 2);
  });
  for (const x of [0.1, 0.2, 0.3]) a.ring(0.008, 0.003, [x, -0.12, 0.405], TWINE, 8, 4, [UP, 0, 0]);
  for (let i = 0; i < 5; i += 1) a.ball(0.012 + a.random() * 0.012, [Math.cos((i / 5) * TAU) * 0.2 + at[0], at[1] - 0.12 - a.random() * 0.07, 0.008], CLAY_TONES.dry, 1, { stretch: [1.3, 1, 0.5] });
  return a;
}

export const POTTERY_PAVEMENT = { pottery_rack: potRack, pottery_sign: paintedSign, pottery_clay: clayByTheDoor };
export const BESIDE_THE_DOOR: readonly (readonly [asset: keyof typeof POTTERY_PAVEMENT, across: number])[] = [["pottery_rack", 1.2], ["pottery_sign", 3.62], ["pottery_clay", 3.62]];
