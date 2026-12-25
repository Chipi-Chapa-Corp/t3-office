import type { Carver } from "../../world/carver.ts";
import { blend, GLOW_CODE, type Vec } from "../../world/sculptor.ts";
import { BRASS, SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { CASE, CASE_BAYS, DAIS, DOOR } from "./hall.ts";

const [PANEL, FRAME, MOULD, GAP, BRONZE, TARNISH, LIP, IVORY, EBONY, STOP, PAPER, INK, IRON] = [
  0x3a271b, 0x54392a, 0x6d4d36, 0x070504, 0x8f7040, 0x5f4a2c, 0xb08d52, 0xe4d9bd, 0x191512, 0xd8ccae, 0xcfc29c, 0x2a2622, 0x26282a,
] as const;

export function casePanel(a: Carver): void {
  const [x, width, middle, height] = [0, CASE_BAYS.wide - 0.1, CASE_BAYS.high / 2, CASE_BAYS.high];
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
    for (const x of [DOOR.halfWidth + 0.26, halfWidth - 0.1]) {
      a.box([0.56, 0.42, 0.5], [side * x, -0.1, 0.25], MOULD, 0.04);
      a.lathe([[0.2, 0], [0.24, 0.1], [0.185, 0.2], [0.17, 2], [0.155, high - 1], [0.2, high - 0.92], [0.22, high - 0.8], [0.27, high - 0.62]], [side * x, -0.12, 0.5], FRAME, 18, { smooth: 40 });
      a.box([0.62, 0.5, 0.14], [side * x, -0.12, high - 0.06], MOULD, 0.03);
    }
  }
  a.box([DOOR.halfWidth * 2, deep - 0.1, high - doorTop], [0, deep / 2 + 0.1, (high + doorTop) / 2], PANEL);
  a.box([DOOR.halfWidth * 2 + 0.3, 0.2, 0.2], [0, -0.02, doorTop + 0.1], MOULD, 0.03);
  a.box([1.3, 0.04, 0.34], [0, -0.05, doorTop + 0.45], BRASS, 0.012);
  a.write("READ IT BACK", 0.125, [0, -0.078, doorTop + 0.45], INK, [0, 0, 0], 0.012);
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
  a.box([0.68, 0.06, 0.46], [0, -0.49, 1.94], GAP);
  a.tube([[-0.36, -0.56, 1.76], [-0.18, -0.625, 1.735], [0.18, -0.625, 1.735], [0.36, -0.56, 1.76]], 0.034, LIP, 9, { smooth: 80 });
  a.box([0.7, 0.13, 0.04], [0, -0.545, 1.715], TARNISH, 0.014);
  a.tube([[-0.34, -0.545, 2.15], [-0.17, -0.575, 2.175], [0.17, -0.575, 2.175], [0.34, -0.545, 2.15]], 0.022, LIP, 8, { smooth: 80 });
  a.at([0, -0.47, 2.4], [0.17, 0, 0], () => a.plate([[-0.36, -0.28], [0.36, -0.28], [0.3, 0.14], [0.02, 0.36], [-0.02, 0.36], [-0.3, 0.14]], 0.05, [0, 0.03, 0], LIP, 0.014, { turn: [UP, 0, 0] }));
  for (const side of SIDES) a.box([0.045, 0.24, 0.66], [side * 0.375, -0.5, 1.98], TARNISH, 0.016);
  a.at([0, -0.505, 1.5], [0.16, 0, 0], () => {
    a.box([0.25, 0.014, 0.115], [0, 0, 0], TARNISH, 0.005);
    a.box([0.225, 0.006, 0.09], [0, -0.007, 0], LIP, 0.002);
    a.write("VOX", 0.055, [0, -0.0115, 0], GAP, [0, 0, 0], 0.0045);
    for (const side of SIDES) a.ball(0.006, [side * 0.108, -0.008, 0], IRON, 1);
  });
}

export function console(a: Carver): void {
  a.box([1.7, 0.62, 0.86], [0, 0.14, 0.43], PANEL, 0.02);
  for (const side of SIDES) {
    a.plate([[-0.3, 0], [0.46, 0], [0.46, 1.66], [0.22, 1.66], [-0.38, 1.04], [-0.38, 0.84]], 0.07, [side * 0.885 - 0.035, 0, 0], FRAME, 0.014, { turn: [UP, 0, UP] });
    a.box([0.012, 0.44, 0.5], [side * 0.923, 0.12, 0.42], MOULD, 0.005);
    a.box([0.72, 0.03, 0.56], [side * 0.4, -0.172, 0.42], blend(PANEL, FRAME, 0.4), 0.012);
  }
  a.box([1.72, 0.1, 0.9], [0, 0.42, 1.21], FRAME, 0.02);
  a.box([1.82, 0.4, 0.05], [0, 0.31, 1.68], MOULD, 0.018);
  for (let bank = 0; bank < 2; bank += 1) {
    const [y, z] = [-0.24 + bank * 0.15, 0.9 + bank * 0.085];
    a.box([1.5, 0.2, 0.05], [0, y + 0.02, z - 0.03], FRAME, 0.008);
    for (let key = 0; key < 35; key += 1) {
      const x = (key - 17) * 0.0405;
      a.box([0.0375, 0.135, 0.018], [x, y, z + (key === 11 && bank === 0 ? -0.006 : 0)], blend(IVORY, 0xb8a87e, a.random() ** 3));
      if (![2, 6].includes(key % 7)) a.box([0.02, 0.085, 0.02], [x + 0.0203, y + 0.027, z + 0.016], EBONY);
    }
  }
  for (const side of SIDES) for (let row = 0; row < 4; row += 1) for (let i = 0; i < 3; i += 1) {
    const pulled = a.random() < 0.3 ? 0.05 : 0.015;
    a.at([side * (0.6 + i * 0.09), 0.36, 1.12 + row * 0.115], [UP, 0, 0], () => {
      a.cylinder(0.012, pulled + 0.01, [0, 0, 0], EBONY, 0, 6);
      a.lathe([[0.014, 0], [0.034, 0.012], [0.028, 0.026], [0.0001, 0.028]], [0, 0, pulled], STOP, 11, { smooth: 60, isOpen: true });
      a.box([0.03, 0.004, 0.0015], [0, 0, pulled + 0.0285], INK);
    });
  }
  a.box([0.86, 0.03, 0.46], [0, 0.3, 1.36], MOULD, 0.012, { turn: [-0.4, 0, 0] });
  a.box([0.9, 0.05, 0.035], [0, 0.17, 1.17], FRAME, 0.01);
}

export function doorLeaf(a: Carver): void {
  const { halfWidth: wide, height } = DOOR;
  a.box([wide - 0.012, 0.07, height], [0, 0.01, height / 2], PANEL, 0.006);
  for (const side of SIDES) a.box([0.13, 0.05, height], [side * (wide / 2 - 0.071), -0.04, height / 2], FRAME, 0.012);
  for (const z of [0.1, 0.92, 1.62, height - 0.07]) a.box([wide - 0.26, 0.05, 0.14], [0, -0.04, z], FRAME, 0.012);
  for (const [from, to] of [[0.17, 0.85], [0.99, 1.55], [1.69, height - 0.14]] as const) {
    a.box([wide - 0.34, 0.03, to - from - 0.08], [0, -0.035, (from + to) / 2], blend(PANEL, FRAME, 0.45), 0.018);
    for (const side of SIDES) a.box([0.018, 0.03, to - from], [side * (wide / 2 - 0.145), -0.052, (from + to) / 2], MOULD, 0.006);
  }
  for (const z of [0.34, 2.04]) {
    a.box([wide - 0.16, 0.014, 0.06], [0, -0.07, z], IRON, 0.004);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) a.ball(0.014, [x, -0.079, z], IRON, 1, { stretch: [1, 0.6, 1] });
  }
  a.ring(0.062, 0.0095, [0, -0.092, 1.2], BRASS, 20, 7, [UP - 0.12, 0, 0]);
  a.lathe([[0.03, 0], [0.026, 0.014], [0.012, 0.024], [0.0005, 0.03]], [0, -0.065, 1.262], BRASS, 14, { smooth: 60, turn: [UP, 0, 0] });
}

const HEAT = [0xffc070, 0xff9a40, 0xe86a1c, 0xb8420c, 0x7a2406, 0x3c0f03, 0x140401] as const;
const SHADES = 6;

export function speakingMouth(a: Carver): void {
  const [columns, steps] = [24, (HEAT.length - 1) * SHADES] as const;
  const loops = Array.from({ length: steps + 1 }, (_, ring) => Array.from({ length: columns + 1 }, (_, i): Vec => {
    const [across, rise] = [Math.cos((i / columns) * TAU), Math.sin((i / columns) * TAU)];
    const share = ring / steps;
    const [wide, high] = [0.335 * share ** 0.8, 0.2 * share];
    return [Math.sign(across) * Math.abs(across) ** 0.55 * wide, -0.56 + share * 0.034, 1.915 + share * 0.03 + Math.sign(rise) * Math.abs(rise) ** 0.6 * high];
  }));
  a.sheet(loops, [0, 5, 1.95], (ring) => ({ color: blend(HEAT[Math.floor(ring / SHADES)]!, HEAT[Math.floor(ring / SHADES) + 1]!, (ring % SHADES) / SHADES), code: GLOW_CODE }), 80);
}
