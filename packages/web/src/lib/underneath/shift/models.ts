import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { BRASS, CREAM, IRON, SIDES, UP, WALNUT } from "../../world/shopJoinery.ts";
import { DESKS } from "../congregation/hall.ts";
import { DESKWORK, SITTERS } from "../crewModels.ts";
import { waiting } from "../habit.ts";
import { HABITS } from "../seat.ts";
import { airy, stating } from "../solids.ts";
import { mop, typewriter } from "../typist.ts";
import { CONSOLE, LIFT, ROOM } from "./office.ts";
import { SLIPS } from "./post.ts";

const [LINO, LINO_WORN, PLASTER, DADO, CEILING, INK, SHADE, BULB, SOOT, STEEL, COFFEE, GLOW, RED, CHAIR] = [
  0x4f564c, 0x474d44, 0x8f8b78, 0x3f4a40, 0x55564c, 0x2a2624, 0x2f4a3c, 0xfff0c4, 0x070706, 0x8d9290, 0x2c1a10, 0xffc070, 0x8f2a24, 0x5a3f2c,
] as const;
const LINE = 0.135;

const slips = Object.fromEntries(SLIPS.map(({ lines }, i) => [`slip_${i}`, () => {
  const a = new Carver(9500 + i, 0);
  a.box([1.12, 0.012, lines.length * LINE + 0.12], [0, 0, 0], CREAM);
  a.box([1.12, 0.014, 0.014], [0, -0.002, (lines.length * LINE) / 2 + 0.03], RED);
  for (const [row, line] of lines.entries()) a.write(line, 0.085, [0, -0.011, ((lines.length - 1) / 2 - row) * LINE - 0.01], INK, [0, 0, 0], 0.0075);
  return a;
}]));

const numbered = (seed: number, text: string) => () => {
  const a = new Carver(seed, 0);
  a.box([0.34, 0.02, 0.17], [0, 0, 0], BRASS, 0.005);
  a.write(text, 0.1, [0, -0.013, 0], INK, [0, 0, 0], 0.008);
  return a;
};

const CARVED = {
  room: () => {
    const a = new Carver(9401, 0.4);
    const { halfWidth, front, back, height } = ROOM;
    const depth = back - front;
    for (let x = 0; x < 18; x += 1) for (let y = 0; y < 14; y += 1) a.box([1.99, 1.99, 0.06], [(x - 8.5) * 2, -front - (y + 0.5) * 2, -0.03], (x + y) % 2 ? LINO : LINO_WORN);
    a.box([halfWidth * 2, depth, 0.1], [0, 0, height + 0.05], CEILING);
    for (let y = 0; y < 7; y += 1) a.box([halfWidth * 2, 0.24, 0.22], [0, -front - 2 - y * 4, height - 0.1], CEILING, 0.02);
    for (const y of [-front, -back]) a.box([halfWidth * 2, 0.3, height], [0, y + Math.sign(y) * 0.15, height / 2], PLASTER);
    a.box([0.3, depth, height], [halfWidth + 0.15, 0, height / 2], PLASTER);
    const [near, far] = [-LIFT.out - LIFT.halfWidth, -LIFT.out + LIFT.halfWidth];
    a.box([0.3, near + back, height], [-halfWidth - 0.15, (near - back) / 2, height / 2], PLASTER);
    a.box([0.3, -front - far, height], [-halfWidth - 0.15, (far - front) / 2, height / 2], PLASTER);
    a.box([0.3, LIFT.halfWidth * 2, height - LIFT.high], [-halfWidth - 0.15, -LIFT.out, (height + LIFT.high) / 2], PLASTER);
    for (const y of [-front - 0.02, -back + 0.02]) a.box([halfWidth * 2, 0.05, 1.1], [0, y, 0.55], DADO, 0.01);
    a.box([0.05, depth, 1.1], [halfWidth - 0.02, 0, 0.55], DADO, 0.01);
    return a;
  },
  lift: () => {
    const a = new Carver(9402, 0.3);
    const { halfWidth, depth, high } = LIFT;
    a.box([depth, halfWidth * 2, 0.08], [-depth / 2, 0, -0.04], WALNUT);
    a.box([depth, halfWidth * 2, 0.08], [-depth / 2, 0, high + 0.04], WALNUT);
    a.box([0.08, halfWidth * 2, high], [-depth + 0.04, 0, high / 2], WALNUT);
    for (const side of SIDES) a.box([depth, 0.08, high], [-depth / 2, side * (halfWidth - 0.04), high / 2], WALNUT);
    a.cylinder(0.2, 0.04, [-depth / 2, 0, high - 0.05], BULB, 0, 14, { glow: true });
    return a;
  },
  lift_leaf: () => {
    const a = new Carver(9403, 0.2);
    a.box([0.08, LIFT.halfWidth, LIFT.high], [0, 0, LIFT.high / 2], STEEL, 0.01);
    for (const z of [0.5, 1.15, 1.8]) a.box([0.02, LIFT.halfWidth - 0.14, 0.5], [0.045, 0, z], 0x767b79, 0.006);
    return a;
  },
  lamp: () => {
    const a = new Carver(9404, 0.2);
    a.cylinder(0.012, 0.55, [0, 0, -0.55], IRON, 0, 6);
    a.lathe([[0.36, 0], [0.3, 0.1], [0.07, 0.2], [0.04, 0.26]], [0, 0, -0.8], SHADE, 16, { smooth: 60, isOpen: true });
    return a;
  },
  bulb: () => {
    const a = new Carver(9405, 0);
    a.ball(0.075, [0, 0, -0.76], BULB, 2, { glow: true });
    return a;
  },
  console: () => {
    const a = new Carver(9406, 0.25);
    const { halfWidth, deep, high } = CONSOLE;
    a.box([halfWidth * 2, deep, 0.06], [0, 0, high], WALNUT, 0.015);
    a.box([halfWidth * 2 - 0.1, deep - 0.12, high - 0.04], [0, 0.03, (high - 0.04) / 2], 0x4d3624, 0.01);
    a.box([1.4, 0.07, 1.24], [0, 0.3, 1.62], WALNUT, 0.02);
    a.box([1.28, 0.02, 1.12], [0, 0.26, 1.62], SOOT);
    a.box([0.3, 0.3, 0.9], [0, 0.42, 2.6], BRASS, 0.03);
    a.at([-0.35, -0.12, high + 0.03], [0, 0, Math.PI], () => typewriter(a, [0, 0, 0]));
    a.box([0.36, 0.26, 0.05], [0.42, -0.1, high + 0.055], IRON, 0.01);
    return a;
  },
  tube: () => {
    const a = new Carver(9407, 0.25);
    a.cylinder(0.15, 2.1, [0, 0, 0.95], BRASS, 0.01, 16);
    for (const z of [1.02, 1.7, 2.6]) a.cylinder(0.175, 0.06, [0, 0, z], 0x8a6a38, 0.012, 16);
    a.box([0.23, 0.08, 0.26], [0, -0.12, 1.35], SOOT, 0.02);
    a.ring(0.15, 0.022, [0, -0.165, 1.35], 0x8a6a38, 18, 6, [UP, 0, 0]);
    return a;
  },
  swallow: () => {
    const a = new Carver(9408, 0);
    a.cylinder(0.12, 0.01, [0, -0.17, 1.35], GLOW, 0, 14, { glow: true, turn: [UP, 0, 0] });
    return a;
  },
  tube_1: numbered(9409, "1"),
  tube_2: numbered(9410, "2"),
  tube_3: numbered(9411, "3"),
  tube_4: numbered(9412, "4"),
  tube_true: numbered(9413, "TRUE"),
  tube_false: numbered(9414, "FALSE"),
  tube_shut: () => {
    const a = new Carver(9415, 0.1);
    a.cylinder(0.17, 0.03, [0, -0.17, 1.35], IRON, 0.006, 16, { turn: [UP, 0, 0] });
    return a;
  },
  yours: numbered(9416, String(DESKS.length + 1)),
  beside_yours: numbered(9417, String(DESKS.length)),
  chair: () => {
    const a = new Carver(9419, 0.25);
    for (let i = 0; i < 4; i += 1) a.box([0.1, 0.4, 0.028], [(i - 1.5) * 0.104, 0.05, 0.448], CHAIR, 0.009);
    a.box([0.42, 0.036, 0.05], [0, -0.13, 0.41], CHAIR, 0.008);
    for (const x of SIDES) {
      a.box([0.034, 0.36, 0.05], [x * 0.185, 0.05, 0.41], CHAIR, 0.008);
      a.box([0.036, 0.036, 0.43], [x * 0.18, -0.12, 0.215], CHAIR, 0.008);
      a.tube([[x * 0.18, 0.24, 0], [x * 0.18, 0.232, 0.45], [x * 0.176, 0.29, 0.97]], 0.02, CHAIR, 8, { smooth: 60 });
      a.tube([[x * 0.18, -0.12, 0.17], [x * 0.18, 0.236, 0.17]], 0.012, CHAIR, 6);
    }
    for (const z of [0.66, 0.78, 0.91]) a.box([0.34, 0.018, 0.07], [0, 0.236 + (z - 0.45) * 0.1, z], CHAIR, 0.008, { turn: [-0.1, 0, 0] });
    a.tube([[-0.18, 0.06, 0.17], [0.18, 0.06, 0.17]], 0.012, CHAIR, 6);
    return a;
  },
  urn: () => {
    const a = new Carver(9421, 0.3);
    a.box([0.9, 0.6, 0.86], [0, 0, 0.43], WALNUT, 0.015);
    a.cylinder(0.18, 0.42, [-0.14, 0, 0.88], STEEL, 0.02, 16);
    a.lathe([[0.18, 0], [0.12, 0.07], [0.02, 0.1]], [-0.14, 0, 1.3], STEEL, 16, { smooth: 60 });
    a.tube([[-0.14, -0.17, 0.98], [-0.14, -0.26, 0.98], [-0.14, -0.26, 0.93]], 0.016, BRASS, 6);
    for (const [x, y] of [[0.16, 0.08], [0.3, 0.1], [0.24, -0.04]] as const) a.cylinder(0.04, 0.08, [x, y, 0.86], CREAM, 0.006, 10);
    return a;
  },
  cup: () => {
    const a = new Carver(9422, 0.1);
    a.lathe([[0.034, 0], [0.045, 0.09]], [0, 0, 0], CREAM, 12, { smooth: 60, isOpen: true });
    a.cylinder(0.041, 0.004, [0, 0, 0.074], COFFEE, 0, 12);
    a.ring(0.024, 0.006, [0.06, 0, 0.045], CREAM, 9, 5, [UP, 0, 0]);
    return a;
  },
  mop: () => {
    const a = new Carver(9423, 0.25);
    mop(a);
    return a;
  },
  ...Object.fromEntries(HABITS.map((habit, i) => [`waiting_${i}`, () => {
    const a = new Carver(9430 + i, 0.25);
    waiting(a, habit);
    return a;
  }])),
  ...SITTERS,
  ...DESKWORK,
  ...slips,
} satisfies Recipes;

export const MODELS: Recipes = stating(CARVED, airy(...Object.keys(CARVED)));
