import { Carver } from "./carver.ts";
import { framed } from "./pieces/fittings.ts";
import { blend, type Vec } from "./sculptor.ts";
import { along, BRASS, CREAM, IRON, SIDES, TAU, UP, WALNUT } from "./shopJoinery.ts";

const WORN_BRASS = 0xe2c07a;
const DARK = 0x2a1b13;
const FOBS = [0x8c3434, 0x2f4a4a, 0x8c3434, 0x6b4430] as const;
const UNLUCKY = 13;

export const HOOKS = { across: 6, rows: 5, wide: 1.2, low: 1.155, step: 0.24, out: -0.045 } as const;

const nameOf = (number: number): string | null => (number === UNLUCKY ? null : `${number}`);

function roomKey(a: Carver, number: number): void {
  const [fob, name] = [FOBS[number % FOBS.length]!, nameOf(number)];
  a.ring(0.0135, 0.0022, [0, 0, -0.012], WORN_BRASS, 11, 4, [UP, 0, 0]);
  a.at([-0.012, 0.002, -0.024], [0, 0.16, 0], () => {
    a.ring(0.0125, 0.0038, [0, 0, -0.012], BRASS, 12, 5, [UP, 0, 0]);
    a.lathe([[0.0062, -0.026], [0.0062, -0.03], [0.0036, -0.032], [0.0036, -0.09], [0.0046, -0.092], [0.0036, -0.096]], [0, 0, 0], BRASS, 8, { smooth: 40 });
    for (const [z, long] of [[-0.077, 0.015], [-0.087, 0.019]] as const) a.box([long, 0.0034, 0.0062], [long / 2 + 0.002, 0, z], WORN_BRASS, 0.001);
  });
  a.at([0.016, -0.005, -0.026], [0, -0.13, 0], () => {
    a.plate([[-0.006, 0], [0.006, 0], [0.017, -0.026], [0.02, -0.046], [0.014, -0.062], [0, -0.068], [-0.014, -0.062], [-0.02, -0.046], [-0.017, -0.026]], 0.006, [0, 0.003, 0], fob, 0.0018, { turn: [UP, 0, 0] });
    a.ball(0.0032, [0, -0.004, -0.009], WORN_BRASS, 1);
    if (name) a.write(name, 0.024, [0, -0.0036, -0.042], WORN_BRASS, [0, 0, 0], 0.0016);
  });
}

export function keyWall(a: Carver): void {
  const { across, rows, wide, low, step } = HOOKS;
  const [bottom, top] = [0.935, 0.935 + rows * step + 0.02];
  a.box([1.3, 0.34, 0.86], [0, 0, 0.45], WALNUT, 0.006);
  a.box([1.24, 0.3, 0.05], [0, 0.01, 0.025], DARK);
  along(3, 1.3, (x) => framed(a, 1.3 / 3 - 0.006, 0.8, [x, -0.168, 0.455], blend(WALNUT, 0xffffff, 0.05), [0, 0, 0]));
  along(3, 1.3, (x) => {
    a.box([0.09, 0.007, 0.022], [x, -0.184, 0.79], BRASS, 0.003);
    a.tube([[x - 0.036, -0.186, 0.79], [x - 0.03, -0.206, 0.782], [x + 0.03, -0.206, 0.782], [x + 0.036, -0.186, 0.79]], 0.0042, WORN_BRASS, 6);
  });
  a.box([1.36, 0.4, 0.034], [0, -0.01, 0.897], blend(WALNUT, 0xffffff, 0.12), 0.01);
  a.box([1.3, 0.02, top - bottom + 0.04], [0, 0.185, (top + bottom) / 2], DARK);
  for (let i = 0; i <= across; i += 1) a.box([0.016, 0.12, top - bottom], [(i / across - 0.5) * wide, 0.12, (top + bottom) / 2], WALNUT, 0.004);
  for (let row = 0; row <= rows; row += 1) a.box([wide + 0.016, 0.125, 0.018], [0, 0.1185, bottom + 0.01 + row * step], blend(WALNUT, 0xffffff, 0.06), 0.004);
  for (const side of SIDES) a.box([0.05, 0.14, top - bottom + 0.04], [side * 0.63, 0.115, (top + bottom) / 2], WALNUT, 0.008);
  for (const [z, out, high] of [[top + 0.022, 0.15, 0.03], [top + 0.047, 0.185, 0.02], [top + 0.066, 0.215, 0.018]] as const) a.box([1.24 + out * 0.6, out, high], [0, 0.185 - out / 2, z], blend(WALNUT, 0xffffff, 0.07), 0.006);
  for (let row = 0; row < rows; row += 1) {
    along(across, wide, (x, i) => {
      const [number, z] = [(rows - 1 - row) * across + i + 1, bottom + 0.02 + row * step];
      const name = nameOf(number);
      a.box([0.052, 0.004, 0.021], [x, 0.054, z - 0.0105 + step], BRASS, 0.0014);
      if (name) a.write(name, 0.0165, [x, 0.0512, z - 0.0105 + step], DARK, [0, 0, 0], 0.0013);
      a.tube([[x, 0.062, low + 0.004 + row * step], [x, 0.044, low - 0.002 + row * step], [x, 0.04, low + 0.007 + row * step]], 0.0026, WORN_BRASS, 5);
      const post = (number * 7) % 5;
      if (post < 2) a.good("paper", () => a.box([0.13, 0.006, 0.088], [x + 0.012, 0.125, z + 0.056], post ? 0xf2e8d0 : 0xd9e2e0, 0.001, { turn: [-0.32, (number % 3) * 0.12 - 0.12, 0] }));
      if (post === 0) a.box([0.022, 0.004, 0.026], [x + 0.055, 0.108, z + 0.078], 0xb8473c, 0, { turn: [-0.32, (number % 3) * 0.12 - 0.12, 0] });
      if (row !== 2) a.at([x, 0.045, low + row * step], [0, 0, 0], () => a.good("key", () => roomKey(a, number)));
    });
  }
  wallClock(a, [0, 0.13, top + 0.245], 0.165);
}

function wallClock(a: Carver, at: Vec, radius: number): void {
  a.at(at, [UP, 0, 0], () => {
    a.lathe([[radius, -0.05], [radius * 1.03, 0], [radius * 1.02, 0.022], [radius * 0.95, 0.034], [radius * 0.88, 0.028], [radius * 0.87, 0.016]], [0, 0, 0], BRASS, 36, { smooth: 45 });
    a.cylinder(radius * 0.875, 0.004, [0, 0, 0.013], CREAM, 0, 32);
    for (let i = 0; i < 60; i += 1) {
      const [turn, isHour] = [(i / 60) * TAU, i % 5 === 0];
      a.box([isHour ? 0.006 : 0.0025, isHour ? 0.02 : 0.009, 0.0024], [Math.sin(turn) * radius * (isHour ? 0.76 : 0.79), Math.cos(turn) * radius * (isHour ? 0.76 : 0.79), 0.0178], DARK, 0, { turn: [0, 0, -turn] });
    }
    for (const [text, x, y] of [["12", 0, 0.56], ["3", 0.57, 0], ["6", 0, -0.56], ["9", -0.57, 0]] as const) a.write(text, 0.034, [x * radius, y * radius, 0.018], DARK, [-UP, 0, 0], 0.0022);
    a.box([0.009, radius * 0.5, 0.003], [Math.sin(-0.98) * radius * 0.22, Math.cos(-0.98) * radius * 0.22, 0.021], IRON, 0.001, { turn: [0, 0, 0.98] });
    a.box([0.0065, radius * 0.74, 0.003], [Math.sin(0.88) * radius * 0.33, Math.cos(0.88) * radius * 0.33, 0.0245], IRON, 0.001, { turn: [0, 0, -0.88] });
    a.ball(0.0085, [0, 0, 0.0255], WORN_BRASS, 2);
  });
}

export function drawBell(a: Carver): void {
  a.lathe([[0.046, 0], [0.047, 0.006], [0.036, 0.012], [0.03, 0.016]], [0, 0, 0], 0x2a2422, 24, { smooth: 45 });
  a.lathe([[0.043, 0.017], [0.0435, 0.021], [0.041, 0.034], [0.031, 0.047], [0.014, 0.054], [0.006, 0.055]], [0, 0, 0], WORN_BRASS, 26, { smooth: 70, foot: 0xa67c38 });
  a.cylinder(0.0042, 0.016, [0, 0, 0.053], 0xb4bac0, 0, 8);
  a.ball(0.0068, [0, 0, 0.069], 0xd5dade, 2, { stretch: [1, 1, 0.7] });
}

export const deskBell = (a: Carver, at: Vec): void => a.at(at, [0, 0, 0], () => a.good("bell", () => drawBell(a)));

export function guestBook(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.good("notebook", () => {
      a.box([0.33, 0.225, 0.008], [0, 0, 0.004], 0x7a2f32, 0.003);
      for (const side of SIDES) {
        const page = [[0.002, 0.021], [0.03, 0.026], [0.09, 0.023], [0.155, 0.013]] as const;
        a.sheet([-0.104, 0.104].map((y) => page.map(([x, z]): Vec => [side * x, y, z])), [0, 0, -0.1], () => ({ color: 0xf8f1df }), 80);
        a.box([0.153, 0.208, 0.007], [side * 0.078, 0, 0.0105], 0xe6dcc4, 0.002);
        for (let i = 0; i < (side < 0 ? 7 : 4); i += 1) a.box([0.1 - (i % 3) * 0.016, 0.0022, 0.0016], [side * 0.078 - (i % 3) * 0.008, 0.074 - i * 0.022, 0.0243], 0x4a5a78, 0, { turn: [0, side * 0.09, 0] });
      }
      a.box([0.007, 0.26, 0.0018], [0.003, -0.03, 0.0262], 0xb8473c);
    });
    a.at([0.2, -0.02, 0.006], [0, 0, 0.4], () => {
      a.tube([[0, -0.07, 0], [0, 0.055, 0]], 0.0052, 0x26343c, 9);
      a.tube([[0, -0.07, 0], [0, -0.09, 0]], 0.003, WORN_BRASS, 7);
      a.box([0.0024, 0.04, 0.0032], [0, 0.035, 0.0058], WORN_BRASS);
    });
  });
}

const loose = (number: number) => () => {
  const a = new Carver(816, 0);
  roomKey(a, number);
  return a;
};

export const LOOSE_KEYS = Object.fromEntries([13, 14, 15, 16, 17, 18].map((number) => [`key_wall#key${number}`, loose(number)]));
