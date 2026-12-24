import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "../shopJoinery.ts";
import { benchTop, legs, pegboard } from "./pegboard.ts";

const [RED, TEAL, MUSTARD, RUBBER, TREAD, LEATHER, COFFEE] = [0xb83c38, 0x3f7f8c, 0xd9a441, 0x2c2d33, 0x1d1e22, 0x5a4a40, 0x3a2318];
const FACING_THE_ROOM: Vec = [UP, 0, 0];

export function helmet(a: Carver, at: Vec, turn: Vec, shell: number, rim: number): void {
  a.at(at, turn, () => a.good("helmet", () => {
    a.ball(0.125, [0, 0, 0.03], shell, 3, { stretch: [0.86, 1.08, 0.78] });
    a.lathe([[0.1, 0], [0.112, 0.004], [0.113, 0.018], [0.108, 0.022]], [0, 0, 0.002], rim, 28, { stretch: [0.94, 1.18, 1], smooth: 50 });
    for (const x of [-0.045, 0, 0.045]) a.tube(Array.from({ length: 7 }, (_, i): Vec => [x * (1 - Math.abs(i - 3) * 0.06), Math.cos((i / 6) * Math.PI) * 0.1, 0.04 + Math.sin((i / 6) * Math.PI) * 0.0875 - Math.abs(x) * 0.18]), 0.006, LEATHER, 6);
    for (const side of SIDES) a.tube([[side * 0.095, -0.03, 0.01], [side * 0.075, -0.05, -0.07], [0, -0.055, -0.115]], 0.0035, 0x6a4a35, 5);
  }));
}

function peg(a: Carver, x: number, z: number, long: number): void {
  a.tube([[x, 0.156, z], [x, 0.156 - long, z], [x, 0.146 - long, z + 0.018]], 0.0045, IRON, 6);
}

function innerTube(a: Carver, x: number, z: number, size: string): void {
  peg(a, x, z, 0.05);
  const loop = Array.from({ length: 22 }, (_, i): Vec => {
    const angle = (i / 22) * TAU;
    const waist = 1 - 0.42 * Math.exp(-(((Math.sin(angle) + 0.15) / 0.34) ** 2));
    return [x + Math.cos(angle) * 0.062 * waist, 0.124 + Math.sin(angle * 2) * 0.007, z - 0.145 + Math.sin(angle) * 0.15];
  });
  a.tube(loop, 0.0115, RUBBER, 7, { isClosed: true });
  a.box([0.094, 0.034, 0.05], [x, 0.122, z - 0.165], MUSTARD, 0.004);
  a.box([0.096, 0.0355, 0.012], [x, 0.122, z - 0.183], CREAM, 0.001);
  a.write(size, 0.024, [x, 0.103, z - 0.16], IRON, [0, 0, 0], 0.0018);
  a.tube([[x + 0.055, 0.115, z - 0.235], [x + 0.03, 0.104, z - 0.238]], 0.0032, BRASS, 6);
}

function headlamp(a: Carver, x: number, z: number, shell: number): void {
  peg(a, x, z + 0.03, 0.03);
  a.at([x, 0.12, z], FACING_THE_ROOM, () => a.good("lamp", () => {
    a.lathe([[0.008, -0.012], [0.022, -0.004], [0.032, 0.014], [0.036, 0.034], [0.036, 0.05]], [0, 0, 0], shell, 18, { smooth: 60 });
    a.ring(0.0355, 0.0035, [0, 0, 0.05], STEEL, 20, 6);
    a.lathe([[0.034, 0.047], [0.026, 0.054], [0, 0.058]], [0, 0, 0], 0xfff0c4, 18, { ...LIT, isOpen: true, smooth: 80 });
    a.box([0.018, 0.03, 0.014], [0, 0.044, 0.018], IRON, 0.003);
  }));
}

function bicycleBell(a: Carver, x: number, z: number, dome: number): void {
  a.at([x, 0.15, z], FACING_THE_ROOM, () => a.good("bell", () => {
    a.cylinder(0.012, 0.022, [0, 0, 0], IRON, 0.002, 10);
    a.lathe([[0.03, 0.02], [0.0315, 0.024], [0.028, 0.038], [0.017, 0.048], [0, 0.051]], [0, 0, 0], dome, 20, { smooth: 70 });
    a.cylinder(0.005, 0.004, [0, 0, 0.05], STEEL, 0.001, 8);
    a.box([0.007, 0.03, 0.005], [0.03, -0.012, 0.024], STEEL, 0.002, { turn: [0, 0, 0.6] });
  }));
}

function coiledLock(a: Carver, x: number, z: number, color: number): void {
  peg(a, x, z, 0.04);
  const coil = Array.from({ length: 57 }, (_, i): Vec => [x + Math.sin((i / 14) * TAU) * (0.05 + (i % 9) * 0.0006), 0.146 - i * 0.0009, z - 0.05 + Math.cos((i / 14) * TAU) * 0.055]);
  a.tube(coil, 0.0055, color, 6);
  a.box([0.024, 0.022, 0.05], [x + 0.01, 0.102, z - 0.112], IRON, 0.005, { turn: [0, 0.3, 0] });
  a.cylinder(0.0045, 0.002, [x + 0.01, 0.0915, z - 0.112], BRASS, 0, 8, { turn: FACING_THE_ROOM });
}

function chainInTheTray(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.12], () => {
    a.box([0.3, 0.2, 0.006], [0, 0, 0.004], 0x8a9398, 0.002);
    for (const side of SIDES) {
      a.box([0.3, 0.007, 0.026], [0, side * 0.1, 0.015], 0x9aa3a8, 0.002);
      a.box([0.007, 0.207, 0.026], [side * 0.15, 0, 0.015], 0x9aa3a8, 0.002);
    }
    for (let i = 0; i < 46; i += 1) {
      const share = i / 45;
      const [turn, out] = [share * TAU * 1.7, 0.028 + share * 0.05];
      const isOver = i > 39;
      const spot: Vec = isOver ? [0.055 + (i - 39) * 0.0165, -0.056 - (i - 39) * 0.004, 0.0165 + Math.sin(((i - 39) / 7) * Math.PI) * 0.02 + (i > 43 ? -0.012 : 0)] : [Math.cos(turn) * out * 1.25 - 0.02, Math.sin(turn) * out * 0.95, 0.0125];
      a.box([0.0125, i % 2 ? 0.0095 : 0.006, 0.0075], spot, i % 2 ? 0x5d6469 : 0xaab1b5, 0.0012, { turn: [0, 0, isOver ? -0.25 : turn + UP] });
    }
    a.at([-0.07, 0.05, 0.032], [0, 0.12, -0.5], () => a.good("tool", () => {
      a.box([0.15, 0.011, 0.007], [0, 0, 0], TEAL, 0.003);
      a.box([0.034, 0.01, 0.012], [0.064, 0, -0.008], CREAM, 0.001);
    }));
  });
}

function mugOfCoffee(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 2.4], () => a.good("mug", () => {
    a.lathe([[0.03, 0], [0.036, 0.004], [0.0375, 0.012], [0.0375, 0.086], [0.0362, 0.089], [0.0335, 0.086], [0.033, 0.056]], [0, 0, 0], WHITE, 22, { smooth: 50, foot: 0xd9dee0 });
    a.lathe([[0.0335, 0.055], [0, 0.056]], [0, 0, 0], COFFEE, 20, { isOpen: true });
    a.lathe([[0.0378, 0.03], [0.0378, 0.046]], [0, 0, 0], RED, 22, { isOpen: true, smooth: 80 });
    a.tube([[0.035, 0, 0.072], [0.058, 0, 0.07], [0.064, 0, 0.046], [0.054, 0, 0.026], [0.035, 0, 0.022]], 0.0052, WHITE, 8);
  }));
}

function tyresBelow(a: Carver, x: number): void {
  for (const [i, wall] of [0xc9a26a, RUBBER, 0xe4dccb, 0xc9a26a].entries()) a.at([x - 0.15 + i * 0.075, 0.0, 0.33], [0.05 - i * 0.02, 0, 0], () => {
    a.ring(0.29, 0.0185, [0, 0, 0], RUBBER, 30, 7, [0, UP, 0]);
    a.ring(0.276, 0.0165, [0, 0, 0], wall, 30, 6, [0, UP, 0]);
    for (let k = 0; k < 30; k += 1) a.box([0.028, 0.012, 0.006], [0, Math.cos((k / 30) * TAU) * 0.3075, Math.sin((k / 30) * TAU) * 0.3075], TREAD, 0, { turn: [(k / 30) * TAU + UP, 0, 0] });
  });
  for (const y of [-0.12, 0.13]) a.box([0.42, 0.03, 0.03], [x, y, 0.05], WALNUT, 0.005);
}

export function gearWall(): Carver {
  const a = new Carver(365, 0.2);
  pegboard(a);
  along(3, 0.96, (x, i) => {
    peg(a, x - 0.02, 1.9, 0.09);
    helmet(a, [x, 0.015, 1.82], [0.42, 0, (i - 1) * 0.12], [TEAL, 0xe9dfc8, MUSTARD][i]!, [CREAM, RED, IRON][i]!);
  });
  for (const [i, size] of ["28", "26", "28"].entries()) innerTube(a, -0.52 + i * 0.13, 1.53, size);
  for (const [i, shell] of [STEEL, IRON, RED].entries()) headlamp(a, -0.06 + i * 0.105, 1.5, shell);
  for (const [i, dome] of [BRASS, STEEL, BRASS, blend(TEAL, WHITE, 0.2)].entries()) bicycleBell(a, -0.075 + i * 0.08, 1.35, dome);
  for (const [i, color] of [TEAL, MUSTARD].entries()) coiledLock(a, 0.37 + i * 0.145, 1.53, color);
  benchTop(a);
  for (const x of [-0.6, 0.02, 0.6]) legs(a, x);
  tyresBelow(a, -0.29);
  a.box([0.5, 0.3, 0.026], [0.31, 0, 0.2], WALNUT, 0.005);
  for (const [i, tone] of [0xc09a68, 0xb38d5c].entries()) a.good("box", () => {
    a.box([0.3 - i * 0.05, 0.22, 0.17], [0.3 + i * 0.03, 0, 0.298 + i * 0.171], tone, 0.004);
    a.box([0.302 - i * 0.05, 0.04, 0.172], [0.3 + i * 0.03, 0, 0.298 + i * 0.171], 0xdcc08c, 0.004);
    a.write(["SADDLES", "PEDALS"][i]!, 0.03, [0.3 + i * 0.03, -0.113, 0.32 + i * 0.171], 0x6a4a2c, [0, 0, 0], 0.002);
  });
  chainInTheTray(a, [-0.24, -0.02, 0.89]);
  mugOfCoffee(a, [0.13, 0.06, 0.89]);
  return a;
}
