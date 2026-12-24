import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { DAIS, DOOR } from "./hall.ts";

const [PANEL, FRAME, MOULD, GAP, BRONZE, TARNISH, LIP, IVORY, EBONY, STOP, PAPER, INK, IRON, STONE, STONE_DARK, STONE_WORN] = [
  0x3a271b, 0x54392a, 0x6d4d36, 0x070504, 0x8f7040, 0x5f4a2c, 0xb08d52, 0xe4d9bd, 0x191512, 0xd8ccae, 0xcfc29c, 0x2a2622, 0x26282a, 0x585147, 0x453f37, 0x8b8474,
] as const;
export const CASE = { halfWidth: 15, deep: 4, high: 5.4 } as const;

function panelled(a: Carver, x: number, width: number, from: number, to: number): void {
  const [middle, height] = [(from + to) / 2, to - from];
  a.box([width, 0.08, height], [x, 0.04, middle], PANEL);
  for (const side of SIDES) {
    a.box([0.16, 0.1, height], [x + side * (width / 2 - 0.08), -0.03, middle], FRAME, 0.02);
    a.box([width, 0.1, 0.18], [x, -0.03, middle + side * (height / 2 - 0.09)], FRAME, 0.02);
  }
  a.box([width - 0.5, 0.06, height - 0.55], [x, -0.012, middle], blend(PANEL, FRAME, a.random() * 0.6), 0.03);
  a.ring(0.055, 0.011, [x + width / 2 - 0.36, -0.07, middle], BRASS, 14, 6, [UP, 0, 0]);
  for (const side of SIDES) a.box([0.03, 0.05, 0.16], [x - width / 2 + 0.03, -0.08, middle + side * height * 0.3], BRASS, 0.006);
}

function moulding(a: Carver, width: number, z: number, out: number, x = 0): void {
  for (const [rise, reach, tall, tone] of [[0, 0.1, 0.09, MOULD], [0.09, 0.2, 0.07, FRAME], [0.16, 0.3, 0.12, MOULD], [0.28, 0.24, 0.05, FRAME]] as const) a.box([width + reach, reach + 0.3, tall], [x, out - reach / 2 + 0.15, z + rise + tall / 2], tone, 0.018);
}

export function organCase(a: Carver): void {
  const { halfWidth, deep, high } = CASE;
  const doorTop = DAIS.rise + DOOR.height;
  for (const side of SIDES) {
    a.box([halfWidth - DOOR.halfWidth, deep - 0.1, high], [side * (halfWidth + DOOR.halfWidth) * 0.5, deep / 2 + 0.1, high / 2], PANEL);
    for (let i = 0; i < 6; i += 1) {
      const wide = (halfWidth - DOOR.halfWidth - 0.5) / 6;
      const x = side * (DOOR.halfWidth + 0.5 + (i + 0.5) * wide);
      panelled(a, x, wide - 0.1, 0.5, 2.9);
      panelled(a, x, wide - 0.1, 3.02, high - 0.1);
    }
    for (const x of [DOOR.halfWidth + 0.26, halfWidth - 0.1]) {
      a.box([0.56, 0.42, 0.5], [side * x, -0.1, 0.25], MOULD, 0.04);
      a.lathe([[0.2, 0], [0.24, 0.1], [0.185, 0.2], [0.17, 2], [0.155, high - 1], [0.2, high - 0.92], [0.22, high - 0.8], [0.27, high - 0.62]], [side * x, -0.12, 0.5], FRAME, 18, { smooth: 40 });
      a.box([0.62, 0.5, 0.14], [side * x, -0.12, high - 0.06], MOULD, 0.03);
    }
  }
  a.box([DOOR.halfWidth * 2, deep - 0.1, high - doorTop], [0, deep / 2 + 0.1, (high + doorTop) / 2], PANEL);
  a.box([DOOR.halfWidth * 2 + 0.3, 0.2, 0.2], [0, -0.02, doorTop + 0.1], MOULD, 0.03);
  a.box([1.3, 0.04, 0.34], [0, -0.05, doorTop + 0.45], BRASS, 0.012);
  a.write("READ IT BACK", 0.15, [0, -0.078, doorTop + 0.45], INK, [0, 0, 0], 0.012);
  moulding(a, halfWidth * 2, high, -0.02);
}

export function flue(a: Carver): void {
  a.lathe([[0.09, 0], [0.13, 0.05], [0.42, 2.2], [0.43, 2.32], [0.42, 2.38], [0.42, 15.4], [0.445, 15.44], [0.445, 15.58], [0.42, 15.62], [0.42, 16], [0.36, 16], [0.36, 14]], [0, 0, 0], BRONZE, 20, { smooth: 40, isOpen: true });
  a.box([0.56, 0.1, 0.42], [0, -0.385, 2.66], GAP, 0.03);
  a.box([0.6, 0.05, 0.05], [0, -0.45, 2.42], LIP, 0.02);
  a.at([0, -0.4, 3.12], [0.16, 0, 0], () => a.box([0.6, 0.05, 0.56], [0, 0, 0], LIP, 0.02));
  for (const side of SIDES) a.box([0.045, 0.12, 0.9], [side * 0.31, -0.4, 2.78], TARNISH, 0.014);
  for (const z of [6, 10.5]) a.cylinder(0.432, 0.05, [0, 0, z], TARNISH, 0.012, 20);
}

export function filingPipe(a: Carver): void {
  a.lathe([[0.42, 0], [0.42, 15.4], [0.46, 15.45], [0.46, 15.6], [0.4, 15.62], [0.4, 14]], [0, 0, 0], TARNISH, 18, { smooth: 40, isOpen: true });
  for (let i = 0; i < 4; i += 1) {
    const z = 1.6 + i * 2.6;
    a.cylinder(0.45, 0.08, [0, 0, z - 0.62], BRASS, 0.02, 18);
    a.cylinder(0.45, 0.08, [0, 0, z + 0.6], BRASS, 0.02, 18);
    a.box([0.48, 0.1, 0.86], [0, -0.38, z], GAP, 0.02);
    a.at([0.25, -0.44, z], [0, 0, i === 1 ? 0.9 : 0.05], () => a.box([0.5, 0.035, 0.88], [-0.25, 0, 0], BRONZE, 0.014));
    if (i === 1) for (let k = 0; k < 5; k += 1) a.box([0.07, 0.03, 0.5 + a.random() * 0.24], [-0.16 + k * 0.08, -0.4 - a.random() * 0.06, z - 0.08], PAPER, 0.004, { turn: [0.08, (a.random() - 0.5) * 0.14, 0] });
    a.box([0.26, 0.02, 0.1], [-0.02, -0.47, z + 0.26], PAPER, 0.004);
    a.box([0.18, 0.008, 0.014], [-0.02, -0.482, z + 0.26], INK);
  }
}

export function voicePipe(a: Carver): void {
  a.lathe([[0.1, 0], [0.13, 0.06], [0.12, 0.12], [0.5, 1.5], [0.52, 1.62], [0.5, 1.7], [0.5, 10.7], [0.53, 10.74], [0.53, 10.9], [0.45, 10.92], [0.45, 9.6]], [0, 0, 0], BRONZE, 28, { smooth: 40, isOpen: true });
  a.box([0.66, 0.12, 0.36], [0, -0.45, 1.95], GAP, 0.04);
  a.box([0.72, 0.07, 0.06], [0, -0.5, 1.74], LIP, 0.025);
  a.at([0, -0.47, 2.4], [0.17, 0, 0], () => a.plate([[-0.36, -0.28], [0.36, -0.28], [0.3, 0.14], [0.02, 0.36], [-0.02, 0.36], [-0.3, 0.14]], 0.05, [0, 0.03, 0], LIP, 0.014, { turn: [UP, 0, 0] }));
  for (const side of SIDES) a.box([0.05, 0.14, 0.78], [side * 0.37, -0.45, 2.02], TARNISH, 0.018);
  a.box([0.24, 0.02, 0.12], [0, -0.52, 1.52], BRASS, 0.005);
}

export function console(a: Carver): void {
  a.box([1.7, 0.62, 0.86], [0, 0.14, 0.43], PANEL, 0.02);
  for (const side of SIDES) {
    a.box([0.09, 0.86, 1.3], [side * 0.88, 0.06, 0.65], FRAME, 0.03);
    a.ball(0.085, [side * 0.88, -0.37, 1.24], MOULD, 2, { stretch: [0.55, 1, 1] });
  }
  a.box([1.7, 0.1, 0.62], [0, 0.42, 1.3], FRAME, 0.02);
  for (let bank = 0; bank < 2; bank += 1) {
    const [y, z] = [-0.24 + bank * 0.15, 0.9 + bank * 0.085];
    a.box([1.5, 0.2, 0.05], [0, y + 0.02, z - 0.03], FRAME, 0.008);
    for (let key = 0; key < 35; key += 1) {
      const x = (key - 17) * 0.0405;
      a.box([0.0375, 0.135, 0.018], [x, y, z + (key === 11 && bank === 0 ? -0.006 : 0)], blend(IVORY, 0xb8a87e, a.random() ** 3), 0.003);
      if (![2, 6].includes(key % 7)) a.box([0.02, 0.085, 0.02], [x + 0.0203, y + 0.027, z + 0.016], EBONY, 0.004);
    }
  }
  for (const side of SIDES) for (let row = 0; row < 4; row += 1) for (let i = 0; i < 3; i += 1) {
    const pulled = a.random() < 0.3 ? 0.05 : 0.015;
    a.at([side * (0.6 + i * 0.09), 0.36, 1.12 + row * 0.115], [UP, 0, 0], () => {
      a.cylinder(0.012, pulled + 0.01, [0, 0, 0], EBONY, 0, 8);
      a.lathe([[0.014, 0], [0.032, 0.008], [0.034, 0.018], [0.028, 0.026], [0.0005, 0.028]], [0, 0, pulled], STOP, 14, { smooth: 60 });
      a.box([0.03, 0.004, 0.0015], [0, 0, pulled + 0.0285], INK);
    });
  }
  a.box([0.86, 0.03, 0.46], [0, 0.3, 1.36], MOULD, 0.012, { turn: [-0.4, 0, 0] });
  a.box([0.9, 0.05, 0.035], [0, 0.17, 1.17], FRAME, 0.01);
}

export function masonry(a: Carver, wide: number, deep: number, columns: number, rows: number, wear: number): void {
  const lines = Array.from({ length: columns + 1 }, (_, i) => -wide / 2 + (i * wide) / columns);
  for (let row = 0; row < rows; row += 1) {
    const slip = row % 2 ? wide / columns / 2 : 0;
    for (let column = 0; column < columns + (slip ? 1 : 0); column += 1) {
      const [x0, x1] = [Math.max(-wide / 2, lines[column]! - slip), Math.min(wide / 2, (lines[column + 1] ?? wide / 2 + slip) - slip)];
      if (x1 - x0 < 0.05) continue;
      const middle = (x0 + x1) / 2;
      const worn = wear * Math.exp(-((middle / (wide * 0.24)) ** 2));
      const size: Vec = [x1 - x0 - 0.022, deep / rows - 0.022, 0.16];
      const at: Vec = [middle + (a.random() - 0.5) * 0.008, ((row + 0.5) * deep) / rows, -0.08 - worn * 0.022 - a.random() * 0.006];
      a.box(size, at, blend(blend(STONE_DARK, STONE, a.random()), STONE_WORN, worn * 0.8), 0.014 + worn * 0.012);
    }
  }
}

export function column(a: Carver): void {
  a.box([3.3, 3.3, 0.34], [0, 0, 0.17], STONE_DARK, 0.05);
  a.lathe([[1.62, 0.34], [1.66, 0.46], [1.58, 0.6], [1.36, 0.68], [1.34, 0.8], [1.44, 0.92], [1.38, 1.04], [1.12, 1.12]], [0, 0, 0], STONE, 24, { smooth: 35, isOpen: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * TAU;
    a.lathe([[0.3, 1.1], [0.24, 1.3], [0.24, 15.2], [0.3, 15.34], [0.24, 15.48], [0.24, 31]], [Math.cos(angle) * 0.86, Math.sin(angle) * 0.86, 0], i % 2 ? STONE : blend(STONE, STONE_DARK, 0.4), 9, { smooth: 60, isOpen: true });
  }
  a.cylinder(0.84, 30, [0, 0, 1], STONE_DARK, 0, 12);
  a.box([0.34, 0.03, 0.2], [0, -1.12, 2.1], IRON, 0.006);
}
