import { Carver } from "../carver.ts";
import { screw } from "../pieces/fittings.ts";
import { blend, mix, type Vec } from "../sculptor.ts";
import { along, any, BLOOMS, LEAVES, REDS, SIDES, SPINES, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { button, daisy, FRESH, GOLDEN, whorl } from "./flowers.ts";
import { trailing } from "./houseplants.ts";

const [SOIL, STEM, CREAM] = [0x4a3428, 0x7c9a4e, 0xf1e6cd];
const [WIDE, HIGH] = [1.05, 0.19];

function scallopedLeaf(a: Carver, at: Vec, size: number, turn: Vec): void {
  a.at(at, turn, () => {
    const rim = (k: number): Vec => {
      const angle = -UP + ((k + 0.5) / 13) * (TAU - 0.5) + 0.25;
      const out = size * (k % 2 ? 1 : 0.9);
      return [Math.cos(angle) * out, Math.sin(angle) * out, out * 0.22];
    };
    const [left, right] = [[0, 1, 2, 3, 4, 5, 6].map(rim), [12, 11, 10, 9, 8, 7, 6].map(rim)];
    a.skin(right, left, [0, 0, -size * 2], any(a, FRESH), { foot: LEAVES[0] });
  });
}

function geranium(a: Carver, x: number, y: number, colors: readonly number[]): void {
  for (let i = 0; i < 8; i += 1) {
    const [turn, out] = [i * GOLDEN + x * 9, 0.03 + 0.05 * Math.sqrt(i / 8)];
    const at: Vec = [x + Math.cos(turn) * out, y + Math.sin(turn) * out * 0.9, HIGH + 0.045 + (1 - i / 8) * 0.07];
    a.tube([[x, y, HIGH - 0.02], at], 0.0028, STEM, 4);
    scallopedLeaf(a, at, 0.036 + a.random() * 0.01, [0.35 + a.random() * 0.3, 0, turn + UP]);
  }
  for (let head = 0; head < 2; head += 1) {
    const color = any(a, colors);
    const turn = x * 7 + head * Math.PI + a.random();
    const top: Vec = [x + Math.cos(turn) * 0.045, y - 0.02 + Math.sin(turn) * 0.05, HIGH + 0.17 + a.random() * 0.05];
    a.tube([[x, y, HIGH - 0.02], [mix(x, top[0], 0.4), mix(y, top[1], 0.3), HIGH + 0.09], top], 0.0032, STEM, 5);
    a.at(top, [(a.random() - 0.5) * 0.4, 0.2 * (head - 0.5), 0], () => {
      for (let i = 0; i < 11; i += 1) {
        const up = 1 - (i / 11) * 1.15;
        const [round, flat] = [i * GOLDEN, Math.sqrt(1 - up * up)];
        a.at([Math.cos(round) * flat * 0.034, Math.sin(round) * flat * 0.034, up * 0.026], [Math.acos(up) * 0.85, 0, round + UP], () =>
          whorl(a, 5, i, () => [[0.002, 0, 0.005], [0.011, 0.004, 0.014], [0.019, 0.003, 0.007]], color, blend(color, WHITE, 0.45), -0.04));
      }
    });
  }
}

function snail(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    a.tube([[-0.03, 0, 0.003], [-0.012, 0, 0.0065], [0.012, 0, 0.007], [0.026, 0, 0.012], [0.03, 0, 0.018]], 0.0058, 0xd8bd8c, 7);
    for (const side of SIDES) {
      a.tube([[0.029, side * 0.002, 0.021], [0.036, side * 0.006, 0.034]], 0.0011, 0xd8bd8c, 4);
      a.ball(0.0021, [0.036, side * 0.006, 0.035], 0x3a2a22, 1);
    }
    a.at([-0.006, 0, 0.024], [UP, 0, 0], () => {
      for (let i = 0; i < 15; i += 1) {
        const share = i / 14;
        const [round, out] = [share * TAU * 1.7 - 1.2, 0.0125 * (1 - share * 0.86)];
        a.ball(0.0085 * (1 - share * 0.55), [Math.cos(round) * out, Math.sin(round) * out, 0], blend(0xb0673a, 0xe9c48e, (i % 3) / 2.4), 1, { stretch: [1, 1, 1.05] });
      }
    });
  });
}

function trough(a: Carver, plate: string): void {
  a.box([WIDE - 0.05, 0.15, 0.02], [0, -0.02, HIGH - 0.03], SOIL, 0, { rough: 0.2 });
  for (const [i, z] of [0.035, 0.0975, 0.16].entries()) {
    for (const y of [-0.112, 0.072]) a.box([WIDE, 0.018, 0.058], [0, y, z], blend(WALNUT, CREAM, 0.06 + (i % 2) * 0.05), 0.005);
    for (const side of SIDES) a.box([0.018, 0.168, 0.058], [side * (WIDE / 2 - 0.012), -0.02, z], blend(WALNUT, CREAM, 0.03 + (i % 2) * 0.05), 0.005);
  }
  a.box([WIDE - 0.04, 0.17, 0.014], [0, -0.02, 0.009], WALNUT, 0.003);
  for (const side of SIDES) {
    a.box([0.034, 0.008, 0.186], [side * 0.36, -0.1245, 0.0955], SPINES[0], 0.003);
    for (const z of [0.035, 0.16]) screw(a, [side * 0.36, -0.1285, z]);
  }
  a.box([0.2, 0.006, 0.046], [0, -0.124, 0.0975], CREAM, 0.002);
  a.print(plate, 0.02, [0, -0.1275, 0.0975], WALNUT, [0, 0, 0], 0.0014);
}

function geraniums(a: Carver): void {
  trough(a, "DRINK ME");
  along(7, 0.94, (x) => geranium(a, x, -0.03 + (a.random() - 0.5) * 0.04, REDS));
  for (const x of [-0.44, -0.13, 0.17, 0.45]) a.at([x, -0.085, HIGH - 0.005], [0, 0, -2.2], () => trailing(a, 0.055, [0.05, 0.16 + a.random() * 0.08]));
  a.at([0.3, -0.075, HIGH + 0.05], [0.25, 0.3, 0.2], () => {
    a.tube([[0, 0, -0.03], [0, 0, 0.02]], 0.0045, 0xa9b2b8, 6);
    a.lathe([[0, 0.012], [0.0085, 0.014], [0.0105, 0.04], [0.009, 0.072], [0.011, 0.098], [0.006, 0.108], [0, 0.109]], [0, 0, 0], 0xd9a13c, 10, { smooth: 60 });
  });
}

function meadow(a: Carver): void {
  trough(a, "NO. 13");
  along(6, 0.92, (x) => geranium(a, x, 0, [BLOOMS[0], BLOOMS[3], BLOOMS[5]]));
  for (let i = 0; i < 15; i += 1) {
    const x = -0.48 + (i / 14) * 0.96;
    const top: Vec = [x + (a.random() - 0.5) * 0.05, -0.08 + (a.random() - 0.5) * 0.04, HIGH + 0.08 + a.random() * 0.13];
    a.tube([[x, -0.05, HIGH - 0.02], top], 0.0028, STEM, 4);
    a.at(top, [0.35 + a.random() * 0.35, 0, (a.random() - 0.5) * 1.2], () => (i % 3 === 1 ? button(BLOOMS[1]) : daisy(i % 3 ? BLOOMS[4] : WHITE)).draw(a, i));
    a.leaf(0.09, 0.026, [x, -0.06, HIGH - 0.01], [0.9, 0, i * 2.1], FRESH[1], FRESH[0], 0.2);
  }
  for (const x of [-0.4, 0.02, 0.42]) a.at([x, -0.085, HIGH - 0.005], [0, 0, -2.2], () => trailing(a, 0.055, [0.07, 0.13 + a.random() * 0.1]));
  snail(a, [-0.235, -0.1215, 0.128], [UP, -0.5, 0]);
}

function mounds(a: Carver, blooms: readonly number[]): void {
  a.box([WIDE, 0.2, HIGH], [0, -0.02, HIGH / 2], WALNUT);
  along(7, 0.94, (x) => {
    a.ball(0.095, [x, -0.03, HIGH + 0.05], any(a, LEAVES), 1, { rough: 0.25, sway: 0.15 });
    for (let i = 0; i < 4; i += 1) a.ball(0.034, [x + Math.cos(i * 2.4) * 0.06, -0.04 + Math.sin(i * 2.4) * 0.06, HIGH + 0.16 + a.random() * 0.05], any(a, blooms), 1, { stretch: [1, 1, 0.8], sway: 0.2 });
  });
}

const windowBox = (plant: (a: Carver) => void, blooms: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.closeUp(() => plant(a), () => mounds(a, blooms));
  return a;
};

const distantWindowBox = (blooms: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.box([WIDE, 0.2, HIGH], [0, -0.02, HIGH / 2], WALNUT);
  along(4, 0.8, (x) => a.ball(0.13, [x, -0.05, 0.21], LEAVES[1], 1, { stretch: [1.1, 0.8, 0.7], sway: 0.15 }));
  along(6, 0.9, (x) => a.ball(0.075, [x, -0.06 + (a.random() - 0.5) * 0.08, 0.33], any(a, blooms), 1));
  return a;
};

export const WINDOW_BOX_PROPS = {
  window_box_red: windowBox(geraniums, REDS, 380),
  window_box_mixed: windowBox(meadow, BLOOMS, 381),
  "window_box_red#far": distantWindowBox(REDS, 380),
  "window_box_mixed#far": distantWindowBox(BLOOMS, 381),
} satisfies Readonly<Record<string, () => Carver>>;
