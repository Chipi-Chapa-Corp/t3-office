import type { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { BRASS, CREAM, IRON, SIDES, TAU, UP, WALNUT } from "../../world/shopJoinery.ts";
import { onTop } from "../furniture.ts";
import { typewriter } from "../typist.ts";
import { CONSOLE, LIFT, ROOM } from "./office.ts";

const [WOOD, WOOD_DARK, BLOTTER, SOOT, BRONZE, STEEL, STEEL_DARK, COFFEE, RED, ENAMEL, SHADE, INSIDE, BULB, INK, PAPER, RUBBER] = [
  0x5b3f2a, 0x3b281b, 0x2f4a3c, 0x070706, 0x86683a, 0x9aa09d, 0x6b716f, 0x2c1a10, 0x8f2a24, 0xe6e0d0, 0x2f4a3c, 0xd9d4c2, 0xfff0c4, 0x2a2624, 0xe0d6bb, 0x191a1b,
] as const;
const MOUTH_UP = 1.35;

export function post(a: Carver): void {
  a.lathe([[0.215, 0.95], [0.215, 0.975], [0.172, 0.985], [0.158, 1.01], [0.15, 1.03], [0.15, 3.05]], [0, 0, 0], BRASS, 28, { smooth: 40, isOpen: true });
  for (const [z, wide] of [[0.975, 0.19], [1.685, 0.168], [2.6, 0.168]] as const) for (let i = 0; i < 8; i += 1) a.ball(0.0095, [Math.cos((i / 8) * TAU) * wide, Math.sin((i / 8) * TAU) * wide, z + 0.012], IRON, 1, { stretch: [1, 1, 0.7] });
  for (const z of [1.66, 1.69, 2.575, 2.605]) a.cylinder(0.182, 0.022, [0, 0, z], BRONZE, 0.006, 28);
  a.lathe([[0.128, 0], [0.128, 0.05], [0.158, 0.058], [0.163, 0.078], [0.15, 0.09], [0.128, 0.086], [0.116, 0.07], [0.112, 0]], [0, -0.1, MOUTH_UP], BRONZE, 28, { smooth: 45, isOpen: true, turn: [UP, 0, 0] });
  a.cylinder(0.114, 0.004, [0, -0.146, MOUTH_UP], SOOT, 0, 24, { turn: [UP, 0, 0] });
  for (const z of [-0.05, 0.05]) a.cylinder(0.012, 0.045, [-0.176, -0.165, MOUTH_UP + z - 0.022], IRON, 0.002, 9);
  a.at([0.03, -0.15, 2.14], [0, 0, 0], () => {
    a.cylinder(0.012, 0.03, [0, 0.02, -0.06], BRONZE, 0, 8);
    a.lathe([[0.062, 0], [0.066, 0.008], [0.066, 0.026], [0.058, 0.032], [0.054, 0.024], [0.0001, 0.024]], [0, 0, 0], BRONZE, 24, { smooth: 40, turn: [UP, 0, 0] });
    a.cylinder(0.054, 0.002, [0, -0.024, 0], ENAMEL, 0, 24, { turn: [UP, 0, 0] });
    for (let i = 0; i < 9; i += 1) a.box([0.0025, 0.0015, 0.01], [Math.cos(i * 0.6 - 0.8) * 0.045, -0.0265, Math.sin(i * 0.6 - 0.8) * 0.045], INK, 0, { turn: [0, UP - i * 0.6 + 0.8, 0] });
    a.box([0.004, 0.002, 0.05], [0.012, -0.0285, 0.014], RED, 0, { turn: [0, 0.7, 0] });
  });
}

export function postShut(a: Carver): void {
  a.cylinder(0.15, 0.02, [0, -0.192, MOUTH_UP], STEEL_DARK, 0.006, 26, { turn: [UP, 0, 0] });
  a.ring(0.062, 0.009, [0, -0.245, MOUTH_UP], IRON, 20, 7, [UP, 0, 0]);
  for (let i = 0; i < 3; i += 1) a.tube([[0, -0.235, MOUTH_UP], [Math.cos(i * 2.094) * 0.06, -0.245, MOUTH_UP + Math.sin(i * 2.094) * 0.06]], 0.006, IRON, 6);
  a.cylinder(0.014, 0.05, [0, -0.205, MOUTH_UP], IRON, 0.002, 10, { turn: [UP, 0, 0] });
  for (let i = 0; i < 8; i += 1) a.ball(0.01, [Math.cos(i * 0.785) * 0.125, -0.214, MOUTH_UP + Math.sin(i * 0.785) * 0.125], STEEL, 1);
}

export function counter(a: Carver): void {
  const { halfWidth, deep, high } = CONSOLE;
  const front = -deep / 2;
  a.box([halfWidth * 2, deep, 0.05], [0, 0, high + 0.005], WOOD, 0.016);
  a.box([halfWidth * 2 - 0.06, deep - 0.05, 0.03], [0, 0.005, high - 0.035], WOOD_DARK, 0.01);
  a.box([halfWidth * 2 - 0.12, deep - 0.16, high - 0.12], [0, 0.03, (high - 0.12) / 2 + 0.07], WOOD_DARK);
  a.box([halfWidth * 2 - 0.2, deep - 0.24, 0.08], [0, 0.05, 0.04], SOOT);
  const bays = 8;
  const wide = (halfWidth * 2 - 0.12) / bays;
  for (let bay = 0; bay < bays; bay += 1) {
    const x = (bay - (bays - 1) / 2) * wide;
    a.box([wide - 0.018, 0.026, 0.15], [x, front + 0.105, high - 0.145], blend(WOOD, WOOD_DARK, a.random() * 0.5), 0.007);
    a.tube([[x - 0.055, front + 0.09, high - 0.135], [x - 0.05, front + 0.062, high - 0.15], [x + 0.05, front + 0.062, high - 0.15], [x + 0.055, front + 0.09, high - 0.135]], 0.0055, BRASS, 6, { smooth: 80 });
    a.box([0.07, 0.004, 0.026], [x, front + 0.09, high - 0.1], PAPER);
    for (const side of SIDES) {
      a.box([0.05, 0.03, 0.58], [x + side * (wide / 2 - 0.034), front + 0.105, 0.38], WOOD, 0.007);
      a.box([wide - 0.018, 0.03, 0.05], [x, front + 0.105, 0.38 + side * 0.265], WOOD, 0.007);
    }
    a.box([wide - 0.2, 0.02, 0.4], [x, front + 0.115, 0.38], blend(WOOD, WOOD_DARK, 0.3 + a.random() * 0.4), 0.012);
  }
  for (const side of SIDES) a.tube([[side * 0.9, front + 0.09, 0.13], [side * 0.9, front - 0.02, 0.13]], 0.012, BRASS, 7);
  a.tube([[-1.15, front - 0.02, 0.13], [1.15, front - 0.02, 0.13]], 0.019, BRASS, 10, { smooth: 60 });
  a.box([1.34, 0.5, 0.006], [0, -0.1, high + 0.032], BLOTTER, 0.002);
  for (const x of SIDES) for (const y of SIDES) a.box([0.07, 0.07, 0.009], [x * 0.64, -0.1 + y * 0.22, high + 0.033], BRASS, 0.002);
  a.at([-0.46, -0.08, high + 0.038], [0, 0, Math.PI - 0.12], () => typewriter(a, [0, 0, 0]));
  a.at([0.72, -0.02, 0], [0, 0, Math.PI], () => onTop(a, "stamps", high + 0.032));
}

export function board(a: Carver): void {
  a.box([1.28, 0.03, 1.12], [0, 0.29, 1.62], SOOT);
  for (const side of SIDES) {
    a.box([0.09, 0.09, 1.34], [side * 0.685, 0.28, 1.62], WOOD, 0.02);
    a.box([1.46, 0.09, 0.09], [0, 0.28, 1.62 + side * 0.605], WOOD, 0.02);
    a.box([0.03, 0.05, 0.94], [side * 0.6, 0.255, 1.62], BRASS, 0.008);
    for (const z of [1.3, 1.62, 1.94]) a.lathe([[0.03, 0], [0.034, 0.012], [0.026, 0.026], [0.0001, 0.03]], [side * 0.6, 0.23, z], BRONZE, 14, { smooth: 50, turn: [UP, 0, 0] });
  }
  a.box([1.5, 0.13, 0.05], [0, 0.26, 2.29], WOOD, 0.016);
  a.box([0.34, 0.26, 0.72], [0, 0.4, 2.66], BRASS, 0.02);
  a.box([0.4, 0.32, 0.05], [0, 0.4, 2.34], BRONZE, 0.012);
  a.box([0.22, 0.01, 0.1], [0, 0.265, 2.6], SOOT);
  for (let i = 0; i < 4; i += 1) a.box([0.22, 0.012, 0.01], [0, 0.262, 2.56 + i * 0.026], BRONZE);
}

export function urn(a: Carver): void {
  a.box([0.94, 0.64, 0.04], [0, 0, 0.84], WOOD, 0.014);
  a.box([0.88, 0.58, 0.76], [0, 0, 0.44], WOOD_DARK, 0.008);
  for (const side of SIDES) {
    a.box([0.41, 0.025, 0.68], [side * 0.212, -0.3, 0.44], WOOD, 0.008);
    a.box([0.29, 0.014, 0.54], [side * 0.212, -0.314, 0.44], blend(WOOD, WOOD_DARK, 0.5), 0.01);
    a.ball(0.016, [side * 0.045, -0.326, 0.5], BRASS, 1);
  }
  a.at([-0.18, 0.04, 0.86], [0, 0, 0], () => {
    for (let i = 0; i < 4; i += 1) a.tube([[Math.cos(i * UP + 0.785) * 0.12, Math.sin(i * UP + 0.785) * 0.12, 0.09], [Math.cos(i * UP + 0.785) * 0.17, Math.sin(i * UP + 0.785) * 0.17, 0.03], [Math.cos(i * UP + 0.785) * 0.19, Math.sin(i * UP + 0.785) * 0.19, 0.008]], 0.011, BRASS, 7, { smooth: 70 });
    a.lathe([[0.1, 0.07], [0.15, 0.09], [0.172, 0.13], [0.185, 0.3], [0.18, 0.44], [0.19, 0.452], [0.19, 0.468], [0.176, 0.476], [0.12, 0.53], [0.05, 0.555], [0.03, 0.56], [0.026, 0.585], [0.04, 0.6], [0.036, 0.62], [0.0001, 0.63]], [0, 0, 0], STEEL, 30, { smooth: 38 });
    a.cylinder(0.189, 0.014, [0, 0, 0.17], BRASS, 0.004, 30);
    for (const side of SIDES) a.tube([[side * 0.182, 0, 0.36], [side * 0.235, 0, 0.375], [side * 0.235, 0, 0.29], [side * 0.186, 0, 0.27]], 0.0115, INK, 8, { smooth: 80 });
    a.tube([[0, -0.165, 0.16], [0, -0.235, 0.16], [0, -0.25, 0.145], [0, -0.25, 0.115]], 0.013, BRASS, 9, { smooth: 80 });
    a.box([0.07, 0.014, 0.014], [0, -0.222, 0.196], RUBBER, 0.005);
    a.cylinder(0.006, 0.03, [0, -0.222, 0.165], BRASS, 0, 7);
    a.cylinder(0.0085, 0.2, [0.075, -0.176, 0.2], COFFEE, 0, 8);
    for (const z of [0.19, 0.4]) a.cylinder(0.013, 0.014, [0.075, -0.176, z], BRASS, 0.003, 9);
  });
  a.box([0.24, 0.13, 0.012], [-0.18, -0.21, 0.866], STEEL_DARK, 0.004);
  a.ball(0.02, [-0.17, -0.21, 0.874], COFFEE, 1, { stretch: [1.4, 1, 0.12] });
  for (const [x, y, turn] of [[0.14, 0.16, 0.5], [0.27, 0.13, 2.2], [0.2, -0.02, 4]] as const) a.at([x, y, 0.86], [0, 0, turn], () => cup(a, false));
  a.at([0.36, -0.06, 0.86], [0, 0, 0.3], () => {
    for (let i = 0; i < 6; i += 1) a.box([0.09, 0.09, 0.002], [0, 0, 0.002 + i * 0.003], ENAMEL, 0, { turn: [0, 0, (a.random() - 0.5) * 0.3] });
  });
}

export function cup(a: Carver, isFull: boolean): void {
  a.lathe([[0.026, 0], [0.03, 0.004], [0.037, 0.02], [0.043, 0.055], [0.0455, 0.088], [0.0425, 0.089], [0.0395, 0.055], [0.03, 0.012], [0.0001, 0.01]], [0, 0, 0], CREAM, 22, { smooth: 60 });
  a.tube([[0.04, 0, 0.072], [0.066, 0, 0.07], [0.068, 0, 0.038], [0.037, 0, 0.026]], 0.0052, CREAM, 8, { smooth: 80 });
  a.ring(0.0442, 0.0012, [0, 0, 0.08], RED, 22, 4);
  if (isFull) a.cylinder(0.0412, 0.003, [0, 0, 0.072], COFFEE, 0, 22);
}

export function lamp(a: Carver): void {
  a.lathe([[0.05, 0], [0.05, -0.012], [0.02, -0.03]], [0, 0, 0], IRON, 14, { smooth: 40, isOpen: true });
  a.cylinder(0.006, 0.52, [0, 0, -0.54], INK, 0, 6);
  a.lathe([[0.02, -0.52], [0.034, -0.53], [0.036, -0.58], [0.07, -0.6], [0.09, -0.64], [0.2, -0.69], [0.31, -0.76], [0.365, -0.805], [0.372, -0.812]], [0, 0, 0], SHADE, 26, { smooth: 50, isOpen: true });
  a.lathe([[0.372, -0.812], [0.36, -0.806], [0.3, -0.768], [0.19, -0.7], [0.08, -0.655], [0.03, -0.645]], [0, 0, 0], INSIDE, 26, { smooth: 50, isOpen: true });
  a.cylinder(0.026, 0.05, [0, 0, -0.7], BRASS, 0.004, 12);
}

export function cabin(a: Carver): void {
  const { halfWidth, depth, high } = LIFT;
  a.box([depth, halfWidth * 2, 0.08], [-depth / 2, 0, -0.04], WOOD_DARK);
  for (let i = 0; i < 6; i += 1) a.box([0.02, halfWidth * 2 - 0.2, 0.008], [-0.2 - i * 0.3, 0, 0.002], BRASS);
  a.box([depth, halfWidth * 2, 0.08], [-depth / 2, 0, high + 0.04], WALNUT);
  a.box([0.08, halfWidth * 2, high], [-depth + 0.04, 0, high / 2], WOOD_DARK);
  for (const side of SIDES) a.box([depth, 0.08, high], [-depth / 2, side * (halfWidth - 0.04), high / 2], WOOD_DARK);
  for (const [z, tall] of [[0.5, 0.78], [1.62, 1.1]] as const) {
    for (let i = 0; i < 3; i += 1) a.box([0.03, 0.46, tall], [-depth + 0.09, (i - 1) * 0.53, z], blend(WOOD, WALNUT, a.random()), 0.012);
    for (const side of SIDES) for (let i = 0; i < 3; i += 1) a.box([0.52, 0.03, tall], [-0.38 - i * 0.6, side * (halfWidth - 0.09), z], blend(WOOD, WALNUT, a.random()), 0.012);
  }
  for (const side of SIDES) {
    a.tube([[-0.2, side * (halfWidth - 0.16), 0.99], [-depth + 0.17, side * (halfWidth - 0.16), 0.99]], 0.018, BRASS, 10, { smooth: 60 });
    for (const x of [-0.35, -1.65]) a.tube([[x, side * (halfWidth - 0.16), 0.99], [x, side * (halfWidth - 0.09), 0.97]], 0.011, BRASS, 7);
  }
  a.at([-0.22, halfWidth - 0.085, 1.34], [0, 0, 0], () => {
    a.box([0.17, 0.02, 0.4], [0, 0, 0], BRASS, 0.006);
    for (let i = 0; i < 4; i += 1) {
      a.cylinder(0.024, 0.012, [0, -0.008, 0.12 - i * 0.085], i === 3 ? BULB : ENAMEL, 0.003, 14, i === 3 ? { turn: [UP, 0, 0], glow: true } : { turn: [UP, 0, 0] });
      a.ring(0.028, 0.0035, [0, -0.012, 0.12 - i * 0.085], BRONZE, 14, 5, [UP, 0, 0]);
    }
  });
  a.lathe([[0.24, 0], [0.24, -0.02], [0.215, -0.03], [0.21, -0.012]], [-depth / 2, 0, high], BRASS, 26, { smooth: 40, isOpen: true });
  a.cylinder(0.205, 0.01, [-depth / 2, 0, high - 0.022], BULB, 0, 26, { glow: true });
}

export function leaf(a: Carver): void {
  const { halfWidth, high } = LIFT;
  a.box([0.06, halfWidth, high], [0, 0, high / 2], STEEL_DARK, 0.008);
  for (const [z, tall] of [[0.46, 0.68], [1.16, 0.52]] as const) {
    a.box([0.016, halfWidth - 0.16, tall], [0.034, 0, z], STEEL, 0.007);
    for (const y of SIDES) for (const up of SIDES) a.ball(0.0105, [0.043, y * (halfWidth / 2 - 0.11), z + up * (tall / 2 - 0.035)], IRON, 1);
  }
  a.box([0.02, 0.42, 0.56], [0.03, 0, 1.79], IRON, 0.01);
  a.box([0.022, 0.34, 0.48], [0.032, 0, 1.79], SOOT);
  for (let i = -1; i <= 1; i += 1) a.box([0.012, 0.012, 0.48], [0.046, i * 0.09, 1.79], BRASS, 0.004);
  for (const side of SIDES) a.box([0.02, 0.02, high - 0.06], [0.036, side * (halfWidth / 2 - 0.02), high / 2], BRASS, 0.006);
}

function poster(a: Carver, lines: readonly string[]): void {
  a.box([0.86, 0.02, 1.12], [0, 0, 0], WOOD, 0.008);
  a.box([0.78, 0.006, 1.04], [0, -0.012, 0], PAPER);
  a.box([0.78, 0.004, 0.18], [0, -0.016, 0.4], RED);
  for (const [row, line] of lines.entries()) a.write(line, 0.115, [0, -0.02, 0.12 - row * 0.2], INK, [0, 0, 0], 0.011);
}

export function walls(a: Carver, plaster: number, dado: number): void {
  const { halfWidth, front, back } = ROOM;
  const lined = (x: number, y: number, turn: number, length: number) => a.at([x, y, 0], [0, 0, turn], () => {
    a.box([length, 0.05, 1.04], [0, 0, 0.56], dado, 0.008);
    a.box([length, 0.07, 0.05], [0, -0.01, 1.1], WOOD_DARK, 0.014);
    a.box([length, 0.075, 0.14], [0, -0.01, 0.07], WOOD_DARK, 0.014);
    a.box([length, 0.05, 0.05], [0, -0.01, 2.62], blend(plaster, dado, 0.4), 0.012);
    for (let at = -length / 2 + 0.75; at < length / 2; at += 1.5) a.box([0.018, 0.008, 0.9], [at, -0.027, 0.58], blend(dado, SOOT, 0.45));
  });
  lined(0, -front - 0.02, 0, halfWidth * 2);
  lined(0, -back + 0.02, Math.PI, halfWidth * 2);
  lined(halfWidth - 0.02, 0, -UP, back - front);
  const [near, far] = [-LIFT.out - LIFT.halfWidth, -LIFT.out + LIFT.halfWidth];
  lined(-halfWidth + 0.02, (near - back) / 2, UP, near + back - 0.2);
  lined(-halfWidth + 0.02, (far - front) / 2 + 0.05, UP, -front - far - 0.1);
  for (const [x, lines] of [[-9, ["SIT UP"]], [-6, ["ASK", "NOBODY"]], [6.4, ["THE POST", "IS NEVER", "WRONG"]], [9.4, ["WARM", "HANDS", "TYPE"]]] as const) a.at([x, -front - 0.03, 1.86], [0, 0, 0], () => poster(a, lines));
  for (const [y, radius] of [[-front - 0.35, 0.09], [-front - 0.62, 0.06]] as const) {
    a.tube([[-halfWidth, y, 2.86], [halfWidth, y, 2.86]], radius, radius > 0.07 ? BRONZE : STEEL_DARK, 10, { smooth: 60 });
    for (let x = -15; x <= 15; x += 5) a.cylinder(radius + 0.015, 0.09, [x - 0.045, y, 2.86], IRON, 0.008, 12, { turn: [0, UP, 0] });
  }
  a.at([-halfWidth + 0.03, -LIFT.out, LIFT.high + 0.33], [0, 0, UP], () => {
    a.box([LIFT.halfWidth * 2 + 0.3, 0.09, 0.16], [0, 0, -0.26], WOOD_DARK, 0.02);
    a.lathe([[0.27, 0], [0.27, 0.03], [0.24, 0.045], [0.23, 0.03], [0.0001, 0.03]], [0, 0, 0], BRASS, 28, { smooth: 40, turn: [UP, 0, 0] });
    a.cylinder(0.228, 0.004, [0, -0.03, 0], ENAMEL, 0, 28, { turn: [UP, 0, 0] });
    for (let i = 0; i < 7; i += 1) a.box([0.008, 0.004, 0.04], [Math.cos((i / 6) * Math.PI) * 0.19, -0.037, Math.sin((i / 6) * Math.PI) * 0.19 - 0.05], INK, 0, { turn: [0, UP - (i / 6) * Math.PI, 0] });
    a.box([0.012, 0.005, 0.2], [0.07, -0.042, -0.07], RED, 0, { turn: [0, 1.75, 0] });
  });
  for (const side of SIDES) a.box([0.09, 0.12, LIFT.high + 0.02], [-halfWidth + 0.03, -LIFT.out + side * (LIFT.halfWidth + 0.06), LIFT.high / 2], WOOD_DARK, 0.02);
}
