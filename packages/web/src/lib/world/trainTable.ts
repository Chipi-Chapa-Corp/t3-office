import { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, CREAM, IRON, OAK, SIDES, TAU, TOYS, UP, WALNUT } from "./shopJoinery.ts";
import { bear, brushTree, engine, wagon } from "./toys.ts";

const [GRASS, GRASS_LIGHT, WATER, SAND, ROOF, PLASTER, ROCK] = [0x7ba05b, 0x92b56c, 0x5fa3bb, 0xd9c493, 0xb4483c, 0xf3e7cf, 0x8f8778];
const TOP = 0.617;
const [WIDE, DEEP] = [1.47, 0.98];

function rounded(wide: number, deep: number, radius: number): [number, number][] {
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], corner) =>
    Array.from({ length: 6 }, (_, i): [number, number] => {
      const turn = (corner + i / 5) * UP;
      return [sx! * (wide / 2 - radius) + Math.cos(turn) * radius, sy! * (deep / 2 - radius) + Math.sin(turn) * radius];
    }));
}

function table(a: Carver): void {
  a.plate(rounded(WIDE - 0.03, DEEP - 0.03, 0.1), 0.03, [0, 0, TOP - 0.03], GRASS, 0.004);
  const rim = rounded(WIDE, DEEP, 0.115).map(([x, y]): Vec => [x, y, TOP - 0.004]);
  a.tube(rim, 0.017, OAK, 8, { isClosed: true });
  a.plate(rounded(WIDE - 0.1, DEEP - 0.1, 0.07), 0.11, [0, 0, TOP - 0.14], 0xffffff, 0.004, { paint: true });
  for (const x of SIDES) for (const y of SIDES) a.lathe([[0.022, 0], [0.028, 0.008], [0.03, 0.05], [0.022, 0.062], [0.026, 0.09], [0.037, 0.3], [0.03, 0.38], [0.038, 0.4], [0.038, TOP - 0.13]], [x * 0.62, y * 0.37, 0], CREAM, 16, { smooth: 45 });
}

function landscape(a: Carver): void {
  const river = [[-0.02, -0.48, 0.05], [0.03, -0.38, 0.05], [0.1, -0.26, 0.055], [0.06, -0.1, 0.06], [0.14, 0.02, 0.075], [0.2, 0.08, 0.05]] as const;
  for (const [lift, grow, color] of [[0.0014, 0.018, SAND], [0.0032, 0, WATER]] as const) {
    a.sheet(river.map(([x, y, half]): Vec[] => [[x - half - grow, y, TOP + lift], [x + half + grow, y, TOP + lift]]), [0, 0, 0], () => ({ color }), 80);
  }
  for (const [x, y, rx, ry] of [[-0.55, -0.32, 0.13, 0.08], [0.58, -0.3, 0.1, 0.12], [-0.1, 0.16, 0.13, 0.1]] as const) a.lathe([[1, 0], [0.96, 0.002], [0, 0.003]], [x, y, TOP], GRASS_LIGHT, 20, { stretch: [rx, ry, 1], isOpen: true });
}

function rails(a: Carver): void {
  for (const rail of [0.325, 0.435]) a.ring(rail, 0.0055, [0, 0, 0.643], 0xa9b1b6, 44, 5);
  for (let i = 0; i < 40; i += 1) a.box([0.15, 0.019, 0.016], [Math.cos((i / 40) * TAU) * 0.38, Math.sin((i / 40) * TAU) * 0.38, 0.63], WALNUT, 0, { turn: [0, 0, (i / 40) * TAU] });
}

function tunnel(a: Carver): void {
  const [sides, rows, inner, long] = [14, 6, 0.112, 0.17];
  a.at([0, 0.38, TOP], [0, 0, 0], () => {
    const arch = (out: number, x: number): Vec[] => Array.from({ length: sides + 1 }, (_, i) => {
      const turn = (i / sides) * Math.PI;
      return [x, Math.cos(turn) * out * 0.86, Math.sin(turn) * out * 1.95 + (out > inner ? 0.012 * Math.sin(i * 2.3 + x * 40) * Math.sin(turn) : 0)];
    });
    a.sheet(Array.from({ length: rows + 1 }, (_, row) => arch(inner + 0.045 + 0.022 * Math.sin((row / rows) * Math.PI), (row / rows - 0.5) * long * 2)), [0, 0, 0.02], (row, column) => ({ color: column < 2 || column > sides - 3 ? ROCK : blend(GRASS, GRASS_LIGHT, 1 - Math.abs(column - sides / 2) / 5) }), 40);
    a.sheet([arch(inner, -long), arch(inner, long)], [0, 0, 1.4], () => ({ color: 0x3a332e }), 80);
    for (const side of SIDES) {
      a.sheet([arch(inner, side * long), arch(inner + 0.045, side * long)], [0, 0, 0.1], () => ({ color: ROCK }), 40);
      for (let i = 0; i < 9; i += 1) {
        const turn = ((i + 0.5) / 9) * Math.PI;
        a.box([0.022, 0.035, 0.03], [side * long, Math.cos(turn) * (inner + 0.012) * 0.86, Math.sin(turn) * (inner + 0.012) * 1.95], blend(PLASTER, ROCK, 0.25 + (i % 2) * 0.2), 0.004, { turn: [turn, 0, 0] });
      }
    }
    brushTree(a, [-0.07, 0, 0.312], 0.1, 0x3d7a4e);
    brushTree(a, [0.06, 0.02, 0.314], 0.075, 0x2f6a45);
  });
}

function station(a: Carver): void {
  a.at([-0.13, -0.17, TOP], [0, 0, -0.35], () => {
    a.box([0.23, 0.12, 0.016], [0, 0, 0.008], blend(PLASTER, ROCK, 0.4), 0.004);
    a.box([0.15, 0.075, 0.085], [0, 0.015, 0.058], PLASTER, 0.003);
    for (const side of SIDES) {
      a.box([0.18, 0.062, 0.008], [0, 0.015 + side * 0.026, 0.118], ROOF, 0.002, { turn: [side * -0.62, 0, 0] });
      a.box([0.022, 0.004, 0.028], [side * 0.05, -0.0235, 0.066], 0x7fb3c4);
      a.box([0.006, 0.006, 0.05], [side * 0.085, -0.045, 0.04], WALNUT, 0.001);
    }
    a.box([0.03, 0.005, 0.05], [0, -0.0235, 0.041], 0x3f7f77, 0.001);
    a.box([0.02, 0.02, 0.04], [0.045, 0.035, 0.14], ROCK, 0.003);
    a.box([0.19, 0.045, 0.005], [0, -0.04, 0.078], ROOF, 0.001, { turn: [0.25, 0, 0] });
    a.cylinder(0.011, 0.004, [0, -0.0225, 0.1], CREAM, 0.001, 14, { turn: [UP, 0, 0] });
    a.box([0.0015, 0.002, 0.008], [0, -0.0275, 0.1035], IRON);
  });
}

export const TRAIN_PROPS = {
  window_train: () => {
    const a = new Carver(336, 0.3);
    table(a);
    landscape(a);
    rails(a);
    tunnel(a);
    station(a);
    brushTree(a, [-0.13, 0.1, TOP], 0.2, 0x3d7a4e);
    brushTree(a, [-0.03, 0.17, TOP], 0.15, 0x4c8a57);
    brushTree(a, [0.6, -0.34, TOP], 0.17, 0x2f6a45);
    bear(a, [-0.61, 0.24, TOP], 0.5, 0.2, 0xd9b48a, TOYS[1]);
    bear(a, [0.61, 0.22, TOP], -0.4, 0.22, 0x7a5a44, 0xf0c04c);
    a.box([0.13, 0.004, 0.026], [0, -DEEP / 2 + 0.045, TOP - 0.085], BRASS, 0.001);
    return a;
  },
} satisfies Record<string, () => Carver>;

const car = (draw: (a: Carver) => void) => () => {
  const a = new Carver(813, 0.2);
  draw(a);
  return a;
};

export const TRAIN_PARTS = {
  "window_train#engine": car(engine),
  "window_train#coal": car((a) => wagon(a, TOYS[1], "coal")),
  "window_train#logs": car((a) => wagon(a, TOYS[2], "logs")),
} satisfies Record<string, () => Carver>;
