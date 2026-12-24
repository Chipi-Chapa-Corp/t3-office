import type { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";

const CRUSTS = [0xc98046, 0xd9a05a, 0xb9713c, 0xe2b56d] as const;
const [WOOD, WICKER, LINEN, STRAP] = [0xcf9a5b, 0xa8743f, 0xe9dcc0, 0xb8402f];
const QUARTER = Math.PI / 2;
const [FRONT_EDGE, DEPTH, WIDTH] = [-0.1, 0.5, 1.5];
const SHELVES = [0.72, 1.12, 1.52] as const;
const REAR_SHELVES = [0.86, 1.36] as const;
const OPEN_BELOW = { isOpen: true, smooth: 80 } as const;

const crust = (i: number) => CRUSTS[i % CRUSTS.length]!;
const across = (count: number, width: number, draw: (side: number, i: number) => void) => Array.from({ length: count }, (_, i) => draw(((i + 0.5) / count - 0.5) * width, i));

function baguette(a: Carver, at: Vec, turn: Vec, i: number): void {
  a.lathe([[0, -0.3], [0.036, -0.23], [0.045, 0], [0.036, 0.23], [0, 0.3]], at, crust(i), 5, { turn, smooth: 80 });
}

function roundLoaf(a: Carver, at: Vec, i: number): void {
  a.lathe([[0.1, 0], [0.13, 0.045], [0.09, 0.115], [0, 0.135]], at, crust(i), 8, OPEN_BELOW);
  a.box([0.17, 0.02, 0.012], [at[0], at[1], at[2] + 0.128], LINEN, 0, { turn: [0, 0, 0.6 + i] });
}

function basketOfBaguettes(a: Carver, [side, back, up]: Vec): void {
  a.lathe([[0.13, 0], [0.17, 0.22], [0.15, 0.2], [0, 0.18]], [side, back, up], WICKER, 9, OPEN_BELOW);
  for (let i = 0; i < 5; i += 1) {
    const angle = i * 1.26 + side;
    baguette(a, [side + Math.cos(angle) * 0.085, back + Math.sin(angle) * 0.085, up + 0.3], [Math.sin(angle) * -0.2, Math.cos(angle) * 0.2, 0], i);
  }
}

function crateOfRolls(a: Carver, [side, back, up]: Vec, width: number): void {
  a.box([width, 0.36, 0.11], [side, back, up + 0.055], WOOD);
  for (const row of [-0.08, 0.08]) across(4, width - 0.06, (x, i) => a.lathe([[0.062, 0], [0.066, 0.03], [0, 0.085]], [side + x, back + row, up + 0.1], crust(i + (row > 0 ? 1 : 0)), 6, OPEN_BELOW));
}

function flourSack(a: Carver, [side, back, up]: Vec): void {
  a.lathe([[0.14, 0], [0.18, 0.06], [0.17, 0.22], [0.06, 0.3], [0.09, 0.36], [0, 0.34]], [side, back, up], LINEN, 9, { ...OPEN_BELOW, stretch: [1, 0.8, 1] });
  a.ring(0.062, 0.012, [side, back, up + 0.3], STRAP, 8, 3);
}

function cakeBox(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0.12], () => {
    a.box([0.36, 0.36, 0.2], [0, 0, 0.1], 0xf4dfe0, 0.008);
    a.box([0.37, 0.05, 0.206], [0, 0, 0.102], STRAP);
    a.box([0.05, 0.37, 0.206], [0, 0, 0.102], STRAP);
    for (const s of [-1, 1]) a.ball(0.05, [s * 0.05, 0, 0.235], STRAP, 1, { stretch: [1.2, 0.5, 0.7] });
  });
}

export function loadBakery(a: Carver, seat: Vec): void {
  const middle = -(FRONT_EDGE - DEPTH / 2);
  const board = (back: number, up: number) => {
    a.box([WIDTH, DEPTH, 0.04], [0, back, up], WOOD, 0.01);
    a.box([WIDTH, 0.02, 0.07], [0, back - DEPTH / 2, up + 0.04], WOOD);
  };
  for (const up of SHELVES) board(middle, up);
  for (const side of [-1, 1]) a.box([0.045, 0.045, 1.5], [side * 0.74, middle - DEPTH / 2, 1.2], WICKER);
  const [low, central, high] = SHELVES.map((up) => up + 0.02) as [number, number, number];
  for (const side of [-0.5, 0, 0.5]) flourSack(a, [side, middle, low]);
  across(5, WIDTH - 0.1, (side, i) => roundLoaf(a, [side, middle - 0.1, central], i));
  for (const side of [-0.52, 0.52]) basketOfBaguettes(a, [side, middle, high]);
  crateOfRolls(a, [0, middle - 0.02, high], 0.56);
  for (const side of [-0.27, 0.27]) a.box([0.045, 0.012, 1.32], [side, middle - DEPTH / 2 - 0.025, 1.38], STRAP);
  const rear = 1.78;
  for (const up of REAR_SHELVES) {
    a.box([WIDTH, 0.44, 0.04], [0, rear, up], WOOD, 0.01);
    for (const side of [-0.38, 0.38]) crateOfRolls(a, [side, rear + 0.02, up + 0.02], 0.66);
  }
  across(5, 1.1, (side, i) => baguette(a, [side, rear, REAR_SHELVES[1] + 0.2 + (i % 2) * 0.05], [0, QUARTER, 0], i));
  cakeBox(a, seat);
}
