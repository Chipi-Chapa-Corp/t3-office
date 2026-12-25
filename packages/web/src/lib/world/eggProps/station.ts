import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { blend, CHROME_CODE, type Vec } from "../sculptor.ts";
import { any, BRASS, IRON, SIDES, TAU, UP, WHITE } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const BRICKS = [0x9c4a37, 0xa8553f, 0x8c402f, 0xb0624a, 0x7e3a2d] as const;
const [MORTAR, STONE, SOOT] = [0xb3a894, 0xa8a196, 0x3a302c] as const;
const TUBE: Skin = { color: 0xb8bec6, code: CHROME_CODE };
const [TRUNK, CORNER, SCARF, GOLD] = [0x5f3520, 0x3a2014, 0x8f2028, 0xd9a336] as const;
const WALL = { half: 0.64, front: -0.09, back: 0.57, low: 0.3, high: 2.4 } as const;
const COURSE = 0.15;
const PROUD = 0.006;

function courses(a: Carver, width: number, out: number): void {
  const count = Math.round((WALL.high - WALL.low) / COURSE);
  const brick = width / Math.round(width / 0.36);
  for (let row = 0; row < count; row += 1) {
    const [z, shift] = [WALL.low + (row + 0.5) * COURSE, row % 2 ? brick / 2 : 0];
    for (let x = -width / 2 - shift; x < width / 2 - 0.01; x += brick) {
      const [from, to] = [Math.max(-width / 2, x) + 0.006, Math.min(width / 2, x + brick) - 0.006];
      if (to - from > 0.03) a.quad(to - from, COURSE - 0.013, [(from + to) / 2, -out - PROUD, z], blend(any(a, BRICKS), SOOT, 0.32 * a.random() * (row / count)));
    }
  }
}

function plaster(a: Carver, out: number): void {
  const high = WALL.high - WALL.low;
  a.quad(WALL.half * 2 - 0.01, high, [0, -out - PROUD, WALL.low + high / 2], 0xc9bda3);
  a.quad(WALL.half * 2 - 0.01, 0.62, [0, -out - PROUD * 2, WALL.low + 0.31], 0x4f6b57);
  a.box([1.0, 0.03, 0.3], [0, -out - 0.018, 1.72], IRON, 0.008);
  a.quad(0.94, 0.24, [0, -out - 0.036, 1.72], 0xf2ecdc);
  a.quad(0.94, 0.1, [0, -out - 0.039, 1.72], 0x1f3f77);
  inscribe(a, "KINGS CROSS", 0.068, [0, -out - 0.042, 1.72], { color: WHITE }, 0.012);
}

function pillar(a: Carver): void {
  const [middle, deep] = [(WALL.front + WALL.back) / 2, WALL.back - WALL.front];
  a.box([WALL.half * 2, deep, WALL.high - WALL.low], [0, middle, (WALL.high + WALL.low) / 2], MORTAR);
  a.at([0, middle, 0], [0, 0, 0], () => {
    courses(a, WALL.half * 2, deep / 2);
    for (const side of SIDES) a.at([0, 0, 0], [0, 0, side * UP], () => courses(a, deep, WALL.half));
    a.at([0, 0, 0], [0, 0, Math.PI], () => plaster(a, deep / 2));
    a.box([WALL.half * 2 + 0.1, deep + 0.1, WALL.low], [0, 0, WALL.low / 2], STONE, 0.022, { foot: 0x7b766d });
    a.box([WALL.half * 2 + 0.07, deep + 0.07, 0.06], [0, 0, WALL.high + 0.03], STONE, 0.012);
    a.box([WALL.half * 2 + 0.17, deep + 0.17, 0.1], [0, 0, WALL.high + 0.11], STONE, 0.028);
  });
}

function plaque(a: Carver): void {
  a.at([0, WALL.front - 0.014, 1.95], [0, 0, 0], () => {
    a.box([0.9, 0.03, 0.4], [0, 0, 0], IRON, 0.008);
    a.box([0.84, 0.03, 0.34], [0, -0.004, 0], 0x8f1f22, 0.004);
    const paint: Skin = { color: 0xfaf4e4 };
    a.at([0, -0.022, 0], [0, 0, 0], () => {
      inscribe(a, "PLATFORM", 0.072, [0, 0, 0.115], paint, 0.013);
      inscribe(a, "9", 0.19, [-0.1, 0, -0.045], paint, 0.034);
      inscribe(a, "3", 0.085, [0.025, 0, 0.005], paint, 0.017);
      inscribe(a, "/", 0.17, [0.078, 0, -0.045], paint, 0.014);
      inscribe(a, "4", 0.085, [0.135, 0, -0.092], paint, 0.017);
    });
  });
}

function trolley(a: Carver): void {
  const [near, wall] = [-0.8, WALL.front + 0.02];
  const steel = (path: readonly Vec[], radius: number) => a.tube(path, radius, TUBE.color, 4, { code: TUBE.code });
  a.mirrored(() => {
    steel([[0.3, wall, 0.2], [0.3, near + 0.05, 0.2], [0.3, near, 0.26], [0.29, near - 0.03, 0.95], [0.26, near - 0.045, 1.02], [0, near - 0.045, 1.02]], 0.016);
    a.at([0.27, near + 0.13, 0.078], [0, UP, 0.3], () => {
      a.cylinder(0.076, 0.034, [0, 0, -0.017], IRON, 0, 10);
      a.cylinder(0.034, 0.042, [0, 0, -0.021], 0x9aa1a9, 0, 8);
    });
    a.box([0.05, 0.05, 0.06], [0.27, near + 0.115, 0.17], 0x6d757f);
  });
  a.tube([[-0.15, near - 0.045, 1.02], [0.15, near - 0.045, 1.02]], 0.022, 0xb3262c, 7);
  for (const y of [near + 0.06, near + 0.36]) steel([[-0.3, y, 0.2], [0.3, y, 0.2]], 0.011);
  steel([[-0.291, near - 0.026, 0.62], [0.291, near - 0.026, 0.62]], 0.011);
}

function luggage(a: Carver): void {
  const front = -0.72;
  a.box([0.54, 0.66, 0.27], [0, front + 0.33, 0.348], TRUNK, 0.014);
  a.box([0.55, 0.67, 0.016], [0, front + 0.33, 0.408], CORNER);
  a.mirrored(() => {
    a.box([0.045, 0.67, 0.282], [0.17, front + 0.33, 0.35], CORNER);
    for (const z of [0.236, 0.46]) a.box([0.07, 0.05, 0.055], [0.243, front + 0.012, z], BRASS);
  });
  a.box([0.07, 0.016, 0.07], [0, front - 0.004, 0.405], BRASS);
  inscribe(a, "HP", 0.075, [0, front - 0.004, 0.31], { color: GOLD }, 0.013);
  a.at([-0.02, 0, 0.484], [0, 0, 0.05], () => {
    a.box([0.44, 0.5, 0.16], [0, front + 0.31, 0.08], 0x7a4a2a, 0.02);
    a.box([0.034, 0.51, 0.168], [0.12, front + 0.31, 0.08], CORNER);
    a.box([0.034, 0.51, 0.168], [-0.08, front + 0.31, 0.08], CORNER);
    a.box([0.09, 0.3, 0.014], [-0.17, front + 0.2, 0.167], SCARF);
    for (let i = 0; i < 4; i += 1) a.box([0.09, 0.014, 0.05], [-0.17, front + 0.053, 0.149 - i * 0.05], i % 2 ? SCARF : GOLD);
  });
}

function owl(a: Carver): void {
  a.at([0.04, -0.43, 0.645], [0, 0, 0.15], () => {
    a.lathe([[0.155, 0], [0.148, 0.034], [0.0001, 0.035]], [0, 0, 0], BRASS, 12, { isOpen: true });
    for (let i = 0; i < 7; i += 1) {
      const [x, y] = [Math.cos((i / 7) * TAU), Math.sin((i / 7) * TAU)];
      a.tube([[x * 0.142, y * 0.142, 0.03], [x * 0.142, y * 0.142, 0.25], [0, 0, 0.375]], 0.0042, BRASS, 3);
    }
    a.ring(0.143, 0.005, [0, 0, 0.235], BRASS, 10, 3);
    a.ring(0.022, 0.005, [0, 0, 0.396], BRASS, 8, 3, [UP, 0, 0]);
    a.lathe([[0.03, 0.04], [0.058, 0.075], [0.066, 0.13], [0.05, 0.185], [0.03, 0.205]], [0, 0.005, 0], 0xf2efe8, 8, { smooth: 100, isOpen: true });
    a.ball(0.05, [0, -0.002, 0.225], WHITE, 2, { stretch: [1.05, 0.95, 0.9] });
    for (const side of SIDES) {
      a.ball(0.045, [side * 0.05, 0.016, 0.125], 0xdcd8cf, 1, { stretch: [0.45, 0.95, 1.5] });
      a.lathe([[0.014, 0], [0.0001, 0.003]], [side * 0.02, -0.0455, 0.232], 0xf0b429, 7, { isOpen: true, turn: [UP, 0, side * 0.35] });
      a.lathe([[0.007, 0.003], [0.0001, 0.005]], [side * 0.02, -0.0455, 0.232], 0x111111, 6, { isOpen: true, turn: [UP, 0, side * 0.35] });
    }
    a.box([0.01, 0.014, 0.02], [0, -0.05, 0.215], 0x3c3a38, 0, { taper: 1.5 });
  });
}

export function platform934(): Carver {
  const a = new Carver(898, 0);
  pillar(a);
  plaque(a);
  trolley(a);
  luggage(a);
  owl(a);
  return a;
}
