import { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { ROTUNDA, SEGMENT } from "./rotunda.ts";
import { book, BRASS, hexagon, PAPER, spine, WOOD } from "./wing/wingModels.ts";

const PAIR = [-1, 1] as const;
const UPRIGHT = Math.PI / 2;
const INK = 0x2b2622;
const SHELF = { width: SEGMENT - 0.34, depth: 0.34, foot: 0.14, pitch: 0.35, rows: 7 } as const;
const BINDINGS = [0x8c3f34, 0x35596a, 0x4f6b41, 0x7a5a36, 0x5d4668, 0x9a7a3c, 0x2f4a44, 0x6d3340] as const;

const LABELS = [0x6d2a24, 0x23323c, 0x2f4a34] as const;

function bind(a: Carver, thick: number, deep: number, tall: number, [x, y, z]: Vec, color: number): void {
  book(a, thick - 0.002, deep, tall, [x, y, z], color, false);
  const [front, style] = [y - deep / 2, a.random()];
  const band = (share: number, high: number, tone: number) => spine(a, thick - 0.002, high, [x, front, z + tall * (share - 0.5)], tone, false, 0.0015);
  if (style < 0.3) {
    band(0.74, tall * 0.17, LABELS[Math.floor(a.random() * LABELS.length)]!);
    for (const share of [0.65, 0.83]) band(share, 0.004, BRASS);
  } else if (style < 0.62) for (const share of [0.16, 0.8, 0.84]) band(share, 0.0045, BRASS);
  else if (style < 0.8) band(0.72, tall * 0.2, PAPER);
}

export function fill(a: Carver, from: number, to: number, up: number, front: number, tallest: number, thickness: number, isNear: boolean): void {
  let x = from;
  let binding = 0;
  let left = 0;
  const pile = isNear && a.random() < 0.22 ? 0.2 : 0;
  while (x < to - pile - 0.03) {
    if (left <= 0) [binding, left] = [BINDINGS[Math.floor(a.random() * BINDINGS.length)]!, 2 + Math.floor(a.random() * 9)];
    left -= 1;
    const thick = Math.min(thickness * (0.7 + a.random() * 0.7), to - pile - x);
    const tall = tallest * (0.72 + a.random() * 0.26);
    const deep = 0.18 + a.random() * 0.05;
    const [at, color] = [[x + thick / 2, front + deep / 2, up + tall / 2] as const, blend(binding, 0x1c1410, a.random() * 0.35)];
    if (isNear) bind(a, thick, deep, tall, at, color);
    else book(a, thick - 0.002, deep, tall, at, color, false);
    x += thick;
  }
  if (pile === 0) return;
  for (let lying = 0, high = up; lying < 3; lying += 1) {
    const thick = 0.03 + a.random() * 0.03;
    a.at([to - pile / 2, front + 0.1, high + thick / 2], [0, UPRIGHT, 0], () => bind(a, thick, 0.17, 0.17 - lying * 0.012, [0, 0, 0], BINDINGS[Math.floor(a.random() * BINDINGS.length)]!));
    high += thick;
  }
}

function shelf(): Carver {
  const a = new Carver(1501, 0.5);
  const { width, depth, foot, pitch, rows } = SHELF;
  const top = foot + rows * pitch;
  a.box([width, 0.04, top], [0, -0.02, top / 2], WOOD.dark);
  a.box([width + 0.04, depth + 0.04, foot], [0, -depth / 2 - 0.02, foot / 2], WOOD.walnut, 0.012);
  for (const x of [-width / 2, -width / 6, width / 6, width / 2]) a.box([0.045, depth, top], [x, -depth / 2, top / 2], WOOD.oak, 0.006);
  for (let row = 1; row <= rows; row += 1) {
    a.box([width, depth - 0.02, 0.026], [0, -depth / 2, foot + row * pitch - 0.013], WOOD.oak);
    for (const column of [-1, 0, 1]) fill(a, (column * width) / 3 - width / 6 + 0.03, (column * width) / 3 + width / 6 - 0.03, foot + (row - 1) * pitch, -depth + 0.03, 0.31, 0.081, true);
  }
  for (let row = 1; row < rows; row += 1) a.box([width - 0.04, 0.012, 0.034], [0, -depth + 0.004, foot + row * pitch - 0.014], WOOD.honey);
  a.box([width + 0.06, depth + 0.06, 0.05], [0, -depth / 2 - 0.015, top + 0.02], WOOD.oak, 0.012);
  a.box([width + 0.12, depth + 0.1, 0.07], [0, -depth / 2 - 0.03, top + 0.075], WOOD.walnut, 0.022);
  return a;
}

function upperShelf(): Carver {
  const a = new Carver(1502, 0.5);
  const width = SEGMENT - 0.26;
  const rows = 6;
  a.box([width, 0.04, rows * 0.4], [0, -0.02, rows * 0.2], WOOD.dark);
  for (let row = 0; row <= rows; row += 1) a.box([width, 0.28, 0.035], [0, -0.14, row * 0.4], WOOD.oak);
  for (let row = 0; row < rows; row += 1) fill(a, -width / 2 + 0.03, width / 2 - 0.03, row * 0.4 + 0.018, -0.26, 0.34, 0.155, false);
  a.box([width + 0.1, 0.36, 0.1], [0, -0.17, rows * 0.4 + 0.05], WOOD.walnut, 0.02);
  return a;
}

function gallery(): Carver {
  const a = new Carver(1503, 0.4);
  const inner = SEGMENT * (1 - 0.95 / ROTUNDA.radius);
  a.plate([[-SEGMENT / 2, 0], [-inner / 2, -0.95], [inner / 2, -0.95], [SEGMENT / 2, 0]], 0.1, [0, 0, -0.1], WOOD.oak);
  a.box([inner, 0.05, 0.2], [0, -0.95, -0.08], WOOD.walnut, 0.012);
  a.box([inner, 0.03, 0.03], [0, -0.985, -0.03], BRASS);
  a.tube([[-inner / 2, -0.93, 0.92], [inner / 2, -0.93, 0.92]], 0.026, BRASS, 7);
  a.tube([[-inner / 2, -0.93, 0.14], [inner / 2, -0.93, 0.14]], 0.012, INK, 5);
  for (let i = 0; i < 13; i += 1) {
    const x = ((i + 0.5) / 13 - 0.5) * inner;
    a.box([0.016, 0.016, 0.9], [x, -0.93, 0.46], INK);
    if (i % 3 === 1) a.ring(0.062, 0.007, [x, -0.93, 0.6], BRASS, 10, 4, [Math.PI / 2, 0, 0]);
  }
  return a;
}

function column(): Carver {
  const a = new Carver(1504, 0.5);
  a.lathe([[0.17, 0], [0.17, 0.12], [0.13, 0.2], [0.105, 0.3], [0.095, 2.55], [0.14, 2.68], [0.14, 2.86], [0.1, 2.98], [0.085, 5.1], [0.14, 5.3], [0.17, 5.55]], [0, 0, 0], WOOD.oak, 18, { smooth: 50 });
  for (const up of [0.24, 2.6, 5.16]) a.ring(0.115, 0.013, [0, 0, up], BRASS, 20, 6);
  return a;
}

function rib(): Carver {
  const a = new Carver(1505, 0.9);
  const { radius, spring, crown, eye } = ROTUNDA;
  const spots = Array.from({ length: 9 }, (_, i): Vec => {
    const angle = (Math.PI / 2) * (i / 8);
    return [0, eye + (radius - 0.06 - eye) * Math.cos(angle), spring + (crown - spring) * Math.sin(angle)];
  });
  a.tube(spots, 0.06, WOOD.honey, 6);
  return a;
}

function eye(): Carver {
  const a = new Carver(1506, 0.3);
  a.ring(ROTUNDA.eye, 0.09, [0, 0, 0], BRASS, 36, 8);
  a.lathe([[ROTUNDA.eye, 0.02], [0.001, 0.02]], [0, 0, 0.12], 0xdfeeff, 24, { isOpen: true, code: LAMP_CODES.parked });
  for (let i = 0; i < 6; i += 1) a.box([ROTUNDA.eye * 2, 0.03, 0.04], [0, 0, 0.04], INK, 0, { turn: [0, 0, (i * Math.PI) / 6] });
  return a;
}

function rail(): Carver {
  const a = new Carver(1507, 0.2);
  a.tube([[-SEGMENT / 2, 0, 0], [SEGMENT / 2, 0, 0]], 0.018, BRASS, 7);
  for (const x of PAIR) a.tube([[x * SEGMENT * 0.3, 0, 0], [x * SEGMENT * 0.3, 0.22, 0.03]], 0.012, BRASS, 5);
  return a;
}

function stop(): Carver {
  const a = new Carver(1508, 0.1);
  a.ball(0.045, [0, 0, 0], BRASS, 3, { smooth: 80 });
  return a;
}

function recess(): Carver {
  const a = new Carver(1518, 0.3);
  const frame = hexagon(0.86).map(([x, z]): Vec => [x, -0.12, z + 1.02]);
  a.box([2.3, 0.03, 2.3], [0, -0.03, 1.15], INK);
  a.at([0, -0.06, 1.02], [Math.PI / 2, 0, 0], () => a.plate(hexagon(0.84), 0.01, [0, 0, 0], PAPER, 0, { code: LAMP_CODES.parked }));
  a.tube(frame, 0.06, WOOD.honey, 6, { isClosed: true });
  return a;
}

export const ROTUNDA_MODELS = {
  lib_shelf: shelf,
  lib_upper: upperShelf,
  lib_gallery: gallery,
  lib_column: column,
  lib_rib: rib,
  lib_eye: eye,
  lib_rail: rail,
  lib_stop: stop,
  lib_recess: recess,
};
