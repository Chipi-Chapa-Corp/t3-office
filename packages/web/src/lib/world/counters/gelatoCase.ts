import { Carver } from "../carver.ts";
import { framed } from "../pieces/fittings.ts";
import { blend, type Vec } from "../sculptor.ts";
import { along, BRASS, CREAM, IRON, LIT, PAINTED, SIDES, STEEL, TAU, UP, WHITE } from "../shopJoinery.ts";

const [WIDE, RIM, STEP] = [1.5, 0.76, 0.27];
const [FOLDS, PER_FOLD, LINES] = [2.1, 5, 12];
const [CHOCOLATE, NUT, SYRUP, WAFER, WAFER_LINE, WATER] = [0x4a2a1e, 0x9fb25a, 0xc23a52, 0xd9a35a, 0xa9702f, 0x9fc4c8];

interface Flavour {
  readonly name: string;
  readonly cream: number;
  readonly fleck: number | null;
  readonly left: number;
}

const FLAVOURS: readonly Flavour[] = [
  { name: "PISTACHIO", cream: 0xb9cc8a, fleck: NUT, left: 1 },
  { name: "STRAWBERRY", cream: 0xf0a3ae, fleck: SYRUP, left: 0.82 },
  { name: "VANILLA", cream: 0xf7e8bd, fleck: null, left: 1 },
  { name: "CHOCOLATE", cream: 0x7a4a34, fleck: CHOCOLATE, left: 0.9 },
  { name: "LEMON", cream: 0xf5dd6e, fleck: null, left: 0.25 },
  { name: "MINT", cream: 0x9ed8bd, fleck: CHOCOLATE, left: 1 },
  { name: "MELON", cream: 0xf3b07a, fleck: null, left: 0.7 },
  { name: "COCONUT", cream: 0xfaf5ea, fleck: 0xd9c9a4, left: 1 },
  { name: "BLUEBERRY", cream: 0xa58fd0, fleck: 0x4a3f86, left: 0.88 },
  { name: "SNOW", cream: 0xeaf4f8, fleck: null, left: 0.95 },
];

function pan(a: Carver, at: Vec, { name, cream, fleck, left }: Flavour, tilt: number): void {
  const [wide, deep] = [0.245, 0.262];
  a.at(at, [0, 0, 0], () => {
    for (const side of SIDES) {
      a.box([0.006, deep, 0.05], [side * (wide / 2 + 0.002), 0, -0.012], STEEL, 0.002);
      a.box([wide + 0.016, 0.008, 0.05], [0, side * (deep / 2 + 0.002), -0.012], STEEL, 0.002);
    }
    const columns = 8;
    const bend = (u: number) => 0.3 * Math.sin(u * 2.6 + tilt * 2);
    const swirl = (u: number, v: number) => Math.abs(Math.sin((v * FOLDS + bend(u)) * Math.PI)) ** 0.7;
    const height = (u: number, v: number) => {
      const dome = Math.max(0, (1 - u ** 4) * (1 - v ** 6)) ** 0.6;
      const scooped = left < 0.95 ? Math.exp(-(((u - 0.35) / 0.42) ** 2 + ((v + 0.3) / 0.4) ** 2)) * (1 - left) * 0.16 : 0;
      return -0.018 + left * dome * (0.046 + swirl(u, v) * 0.03) - scooped;
    };
    const spot = (u: number, v: number): Vec => [u * wide * 0.5, v * deep * 0.5, height(u, v)];
    a.sheet(
      Array.from({ length: LINES * 2 + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, i) => {
        const u = (i / columns) * 2 - 1;
        return spot(u, Math.max(-1, Math.min(1, ((row - LINES) / PER_FOLD - bend(u)) / FOLDS)));
      })),
      [0, 0, -1],
      { color: blend(cream, WHITE, 0.3), foot: blend(cream, 0x4a2a3a, 0.3) },
      80,
    );
    if (fleck !== null) for (let i = 0; i < 15; i += 1) {
      const [u, v] = [Math.cos(i * 2.39996) * Math.sqrt((i + 0.5) / 15) * 0.74, Math.sin(i * 2.39996) * Math.sqrt((i + 0.5) / 15) * 0.74];
      const [x, y, z] = spot(u, v);
      a.ball(0.0062, [x, y, z + 0.001], fleck, 1, { stretch: [1, 0.7, 0.6], turn: [0, 0.3, i] });
    }
    const sign = at[1] < 0 ? -1 : 1;
    a.at([0.035 * tilt, sign * (deep / 2 - 0.02), 0.075], [-0.3, 0, 0], () => {
      a.box([0.0035, 0.0035, 0.09], [0, 0.003, -0.05], STEEL);
      a.box([0.034 + name.length * 0.0135, 0.004, 0.034], [0, 0, 0], CREAM, 0.002);
      a.print(name, 0.0165, [0, -0.0028, 0], IRON, [0, 0, 0], 0.0011);
    });
  });
}

function wafer(a: Carver, at: Vec, turn: Vec, long = 0.13): void {
  a.at(at, turn, () => {
    const sides = 14;
    const ring = (share: number): Vec[] => Array.from({ length: sides + 1 }, (_, i) => [Math.cos((i / sides) * TAU) * 0.0365 * share, Math.sin((i / sides) * TAU) * 0.0365 * share, share * long]);
    a.sheet([ring(0.05), ring(0.3), ring(0.55), ring(0.8), ring(1)], [0, 0, long * 0.7], (row, column) => ({ color: (row + column) % 2 ? WAFER : blend(WAFER, WAFER_LINE, 0.45) }), 80);
    a.ring(0.0358, 0.0024, [0, 0, long], WAFER_LINE, 16, 5);
  });
}

function scooped(a: Carver, x: number, colors: readonly number[]): void {
  a.at([x, 0.18, 1.262], [0, 0, 0], () => a.good("ice_cream", () => {
    wafer(a, [0, 0, 0], [0, 0, 0], 0.15);
    for (const [i, color] of colors.entries()) {
      const z = 0.168 + i * 0.052;
      a.lathe([[0.022, -0.026], [0.043, -0.021], [0.0445, -0.014], [0.038, -0.009], [0.0425, 0.004], [0.036, 0.024], [0.02, 0.037], [0, 0.041]], [i * 0.004, 0, z], color, 16, { smooth: 80, foot: blend(color, 0x3a2a3a, 0.16) });
    }
  }));
}

function penguin(a: Carver, at: Vec): void {
  a.at(at, [0.1, 0, 0.5], () => {
    a.ball(0.018, [0, 0, 0.014], 0x2b3038, 2, { stretch: [0.86, 0.8, 1.25] });
    a.ball(0.0145, [0, -0.0052, 0.012], WHITE, 2, { stretch: [0.8, 0.75, 1.2] });
    a.ball(0.0125, [0, -0.001, 0.038], 0x2b3038, 2);
    a.lathe([[0.0038, 0], [0, 0.009]], [0, -0.012, 0.0365], 0xe8963a, 8, { turn: [UP, 0, 0] });
    for (const side of SIDES) {
      a.ball(0.0017, [side * 0.0048, -0.0118, 0.041], WHITE, 1);
      a.ball(0.0075, [side * 0.0165, 0, 0.018], 0x2b3038, 1, { stretch: [0.4, 0.8, 1.7], turn: [0, side * -0.35, 0] });
    }
  });
}

export function gelatoCase(): Carver {
  const a = new Carver(322, 0.25);
  a.box([WIDE - 0.08, 0.54, 0.09], [0, 0.02, 0.045], 0x241b16);
  a.box([WIDE, 0.6, 0.6], [0, 0.01, 0.38], WHITE, 0.012, PAINTED);
  along(3, WIDE, (x) => framed(a, WIDE / 3 - 0.008, 0.5, [x, -0.288, 0.37], WHITE, [0, 0, 0], PAINTED));
  a.box([WIDE + 0.03, 0.68, 0.032], [0, 0, 0.7], CREAM, 0.01);
  for (const side of SIDES) a.box([WIDE + 0.01, 0.045, 0.05], [0, side * 0.3125, 0.74], STEEL, 0.008);
  for (const side of SIDES) a.box([0.045, 0.6, 0.05], [side * (WIDE / 2 - 0.018), 0, 0.74], STEEL, 0.008);
  a.box([WIDE - 0.07, 0.6, 0.01], [0, 0, 0.716], 0x4a5258);
  FLAVOURS.forEach((flavour, i) => pan(a, [-0.57 + (i % 5) * STEP, i < 5 ? -0.143 : 0.143, RIM], flavour, ((i * 3) % 5) - 2));
  penguin(a, [0.532, 0.12, RIM + 0.068]);
  a.at([0.66, -0.143, RIM - 0.012], [0, 0, 0], () => {
    a.lathe([[0.05, -0.02], [0.054, 0.016], [0.058, 0.018], [0.057, 0.022], [0.051, 0.018]], [0, 0, 0], STEEL, 22, { smooth: 45 });
    a.lathe([[0.0525, 0.008], [0, 0.008]], [0, 0, 0], WATER, 20, { isOpen: true });
  });
  for (const side of SIDES) {
    a.tube([[side * (WIDE / 2 - 0.02), 0.31, 0.76], [side * (WIDE / 2 - 0.02), 0.3, 1.18], [side * (WIDE / 2 - 0.02), 0.26, 1.25], [side * (WIDE / 2 - 0.02), 0.04, 1.255]], 0.0095, BRASS, 9);
    a.ball(0.013, [side * (WIDE / 2 - 0.02), 0.032, 1.255], BRASS, 2);
  }
  a.box([WIDE - 0.02, 0.27, 0.02], [0, 0.18, 1.262], CREAM, 0.006);
  a.box([WIDE - 0.02, 0.012, 0.03], [0, 0.043, 1.262], BRASS, 0.004);
  a.box([WIDE - 0.12, 0.03, 0.012], [0, 0.11, 1.248], 0xfff0cf, 0.003, LIT);
  scooped(a, -0.55, [0xf0a3ae]);
  scooped(a, -0.41, [0xb9cc8a, 0xf7e8bd]);
  scooped(a, -0.27, [0x7a4a34, 0x9ed8bd, 0xf0a3ae]);
  for (const x of [-0.55, -0.41, -0.27]) a.ring(0.026, 0.0045, [x, 0.18, 1.362], BRASS, 18, 6);
  a.box([0.42, 0.012, 0.09], [-0.41, 0.235, 1.315], BRASS, 0.004);
  for (let stack = 0; stack < 2; stack += 1) for (let i = 0; i < 6 - stack * 2; i += 1) wafer(a, [0.02 + stack * 0.1, 0.18, 1.272 + i * 0.026], [0, 0, i], 0.13);
  a.at([0.34, 0.17, 1.272], [0, 0, 0], () => {
    for (let i = 0; i < 5; i += 1) a.lathe([[0.03, 0], [0.041, 0.045], [0.0435, 0.046], [0.042, 0.049], [0.039, 0.044]], [0, 0, i * 0.011], i % 2 ? 0xe99a8a : CREAM, 18, { smooth: 45 });
    a.lathe([[0.033, 0], [0.036, 0.085], [0.034, 0.085], [0.031, 0.01]], [0.11, 0.01, 0], STEEL, 16, { smooth: 45 });
    for (let i = 0; i < 9; i += 1) a.box([0.0075, 0.0028, 0.11], [0.11 + Math.cos(i * 2.4) * 0.018, 0.01 + Math.sin(i * 2.4) * 0.018, 0.062 + (i % 3) * 0.004], [0xe99a8a, 0x9cc9b0, 0xf0c95a][i % 3]!, 0.001, { turn: [Math.sin(i * 2.4) * -0.16, Math.cos(i * 2.4) * 0.16, i] });
  });
  a.lathe([[0.012, 0], [0.024, 0.0014], [0.012, 0.0024], [0, 0.0024]], [0.2, -0.312, RIM + 0.006], FLAVOURS[4]!.cream, 12, { stretch: [1.4, 0.55, 1] });
  return a;
}
