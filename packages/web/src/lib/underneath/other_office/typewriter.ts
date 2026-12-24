import type { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { print } from "../print.ts";

const [JAPAN, EDGE, STEEL, BRASS, PAPER, KEY, RUBBER, RIBBON, RED] = [0x14161a, 0x2b2f36, 0x9a9fa6, 0xa8833f, 0xdcd2b8, 0xe6dfcb, 0x26262a, 0x1b1a22, 0x8a2524] as const;
const UP = Math.PI / 2;
const SIDES = [-1, 1] as const;
const FACING: Vec = [UP, 0, 0];
const ALONG: Vec = [0, UP, 0];
const LETTERS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"] as const;
const [ROW, PITCH] = [0.031, 0.031] as const;
const BARS = 21;
const PLATEN: Vec = [0, 0.085, 0.205];
const LINES = [0.15, 0.128, 0.15, 0.09, 0.15, 0.141, 0.062] as const;

function body(a: Carver): void {
  for (const side of SIDES) {
    a.plate([[-0.17, 0.02], [0.15, 0.02], [0.15, 0.17], [0.03, 0.175], [0.0, 0.135], [-0.07, 0.085], [-0.17, 0.05]].map(([y, z]): [number, number] => [y!, z!]), 0.022, [side * 0.178 - 0.011, 0, 0], JAPAN, 0.005, { turn: [UP, 0, UP] });
    for (const y of [-0.14, 0.125]) a.cylinder(0.017, 0.022, [side * 0.165, y, 0], RUBBER, 0.004, 12);
    a.tube([[side * 0.19, -0.15, 0.045], [side * 0.19, -0.07, 0.077], [side * 0.19, 0, 0.125]], 0.0016, BRASS, 4);
  }
  a.box([0.36, 0.31, 0.018], [0, -0.01, 0.03], JAPAN, 0.006);
  a.box([0.36, 0.02, 0.14], [0, 0.145, 0.1], JAPAN, 0.008);
  a.box([0.35, 0.022, 0.035], [0, -0.158, 0.035], JAPAN, 0.009);
  a.box([0.25, 0.013, 0.05], [0, -0.012, 0.128], JAPAN, 0.005, { turn: [0.5, 0, 0] });
  print(a, "OTHER", 0.024, [0, -0.022, 0.134], BRASS, [0.5 - UP, 0, 0], 0.0036);
}

function keys(a: Carver): void {
  LETTERS.forEach((letters, row) => {
    const [y, z] = [-0.038 - row * ROW, 0.116 - row * 0.0165];
    [...letters].forEach((letter, i) => {
      const x = (i - 4.5) * PITCH + [0, 0.008, 0.018, 0.034][row]!;
      a.lathe([[0.0115, 0], [0.0125, 0.0025], [0.0112, 0.005]], [x, y, z], STEEL, 9, { smooth: 60, isOpen: true });
      a.lathe([[0.0103, 0.0055], [0, 0.0056]], [x, y, z], KEY, 9, { isOpen: true });
      print(a, letter, 0.009, [x, y, z + 0.0064], JAPAN, [-UP, 0, 0], 0.0014);
      a.tube([[x, y, z], [x, y + 0.006, z - 0.045]], 0.0016, STEEL, 3);
    });
  });
  a.box([0.19, 0.016, 0.008], [0, -0.166, 0.062], EDGE, 0.004);
  for (const side of SIDES) a.tube([[side * 0.075, -0.164, 0.06], [side * 0.075, -0.12, 0.04]], 0.0026, STEEL, 5);
}

function typeBars(a: Carver): void {
  const [across, deep] = [0.092, 0.066] as const;
  for (let i = 0; i < BARS; i += 1) {
    const angle = Math.PI * (0.06 + (0.88 * i) / (BARS - 1));
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    if (i === 12) {
      a.tube([[x * across * 0.5, 0.05 - y * deep * 0.5, 0.14], [x * 0.012, 0.055, 0.2]], 0.0018, STEEL, 3);
      a.box([0.007, 0.012, 0.01], [x * 0.012, 0.055, 0.203], STEEL, 0.001);
      continue;
    }
    a.tube([[x * across * 0.42, 0.05 - y * deep * 0.36, 0.142], [x * across, 0.05 - y * deep, 0.158]], 0.0017, STEEL, 3);
    a.box([0.006, 0.012, 0.009], [x * across, 0.05 - y * deep, 0.161], STEEL, 0, { turn: [0, 0, angle] });
  }
  a.tube(Array.from({ length: 15 }, (_, i): Vec => [Math.cos((i / 14) * Math.PI) * 0.104, 0.052 - Math.sin((i / 14) * Math.PI) * 0.076, 0.154]), 0.005, EDGE, 7);
  a.tube(Array.from({ length: 11 }, (_, i): Vec => [Math.cos((i / 10) * Math.PI) * 0.04, 0.052 - Math.sin((i / 10) * Math.PI) * 0.026, 0.14]), 0.0055, BRASS, 7);
}

function ribbon(a: Carver): void {
  for (const side of SIDES) {
    const at: Vec = [side * 0.135, 0.02, 0.172];
    a.cylinder(0.034, 0.003, at, STEEL, 0, 20);
    a.cylinder(side < 0 ? 0.028 : 0.019, 0.013, [at[0], at[1], at[2] + 0.003], RIBBON, 0, 16);
    a.cylinder(0.034, 0.003, [at[0], at[1], at[2] + 0.016], STEEL, 0.001, 20);
    a.cylinder(0.006, 0.012, [at[0], at[1], at[2] + 0.018], BRASS, 0.002, 10);
    for (let i = 0; i < 3; i += 1) a.cylinder(0.006, 0.001, [at[0] + Math.cos(i * 2.1) * 0.021, at[1] + Math.sin(i * 2.1) * 0.021, at[2] + 0.0188], JAPAN, 0, 9);
    const guide = [[side * 0.115, 0.044], [side * 0.03, 0.057], [0, 0.057]] as const;
    for (let i = 1; i < guide.length; i += 1) {
      const [[ax, ay], [bx, by]] = [guide[i - 1]!, guide[i]!];
      for (const [z, color] of [[0.186, RIBBON], [0.18, RED]] as const) a.box([Math.hypot(bx - ax, by - ay), 0.0012, 0.006], [(ax + bx) / 2, (ay + by) / 2, z], color, 0, { turn: [0, 0, Math.atan2(by - ay, bx - ax)] });
    }
    a.tube([[side * 0.014, 0.055, 0.15], [side * 0.014, 0.055, 0.196]], 0.0018, STEEL, 5);
  }
}

function carriage(a: Carver): void {
  const [, y, z] = PLATEN;
  const shift = 0.045;
  a.box([0.44, 0.04, 0.012], [shift, y + 0.03, z - 0.028], EDGE, 0.004);
  a.cylinder(0.021, 0.37, [shift - 0.185, y, z], RUBBER, 0.002, 22, { turn: ALONG });
  for (const side of SIDES) {
    a.plate([[-0.035, -0.025], [0.045, -0.025], [0.045, 0.01], [0.01, 0.032], [-0.025, 0.022]], 0.008, [shift + side * 0.192 - 0.004, y, z], JAPAN, 0.002, { turn: [UP, 0, UP] });
    a.cylinder(0.008, 0.05, [shift + side * 0.215 - 0.025, y, z], STEEL, 0.001, 10, { turn: ALONG });
    a.cylinder(0.021, 0.02, [shift + side * 0.235 - 0.01, y, z], JAPAN, 0.005, 20, { turn: ALONG });
  }
  a.tube([[shift - 0.2, y + 0.01, z + 0.02], [shift - 0.225, y - 0.03, z + 0.03], [shift - 0.255, y - 0.085, z + 0.028]], 0.0036, STEEL, 7);
  a.ball(0.0075, [shift - 0.257, y - 0.09, z + 0.028], STEEL, 2);
  a.tube([[shift - 0.165, y - 0.024, z + 0.02], [shift + 0.165, y - 0.024, z + 0.02]], 0.0024, STEEL, 6);
  for (const x of [-0.09, 0.09]) a.cylinder(0.007, 0.02, [shift + x - 0.01, y - 0.024, z + 0.02], RUBBER, 0.001, 12, { turn: ALONG });
  const page = (u: number, up: number): Vec => [shift - 0.01 + u, y + 0.004 + 0.3 * up * up + up * 0.1, z + 0.02 + up];
  a.sheet(Array.from({ length: 6 }, (_, row) => [-0.105, 0.105].map((u) => page(u, (row / 5) * 0.21))), [0, y - 1, z], () => ({ color: PAPER }), 180);
  a.sheet(Array.from({ length: 6 }, (_, row) => [-0.105, 0.105].map((u): Vec => {
    const [px, py, pz] = page(u, (row / 5) * 0.21);
    return [px, py + 0.0015, pz];
  })), [0, y + 2, z], () => ({ color: PAPER }), 180);
  LINES.forEach((long, i) => {
    const [px, py, pz] = page(-0.085 + long / 2, 0.165 - i * 0.02);
    for (let from = -long / 2; from < long / 2 - 0.01; from += 0.028) a.quad(0.021, 0.0045, [px + from + 0.012, py - 0.0016, pz], 0x3a3530, { turn: [-0.18, 0, 0] });
  });
}

function bell(a: Carver): void {
  a.lathe([[0.004, 0.03], [0.014, 0.028], [0.024, 0.018], [0.028, 0], [0.03, -0.002]], [-0.21, 0.09, 0.115], BRASS, 22, { smooth: 70, isOpen: true });
  a.cylinder(0.005, 0.008, [-0.21, 0.09, 0.143], STEEL, 0.001, 8);
  a.tube([[-0.21, 0.09, 0.112], [-0.19, 0.09, 0.09]], 0.003, STEEL, 5);
  a.tube([[-0.188, 0.045, 0.1], [-0.21, 0.052, 0.112]], 0.002, STEEL, 4);
  a.ball(0.005, [-0.212, 0.054, 0.114], STEEL, 1);
}

export function typewriter(a: Carver): void {
  body(a);
  keys(a);
  typeBars(a);
  ribbon(a);
  carriage(a);
  bell(a);
  for (const x of SIDES) for (const z of [0.045, 0.15]) a.cylinder(0.005, 0.003, [x * 0.187, 0.13, z], STEEL, 0.001, 10, { turn: [0, x * UP, 0] });
  a.cylinder(0.009, 0.004, [0.12, -0.17, 0.035], BRASS, 0.001, 12, { turn: FACING });
}
