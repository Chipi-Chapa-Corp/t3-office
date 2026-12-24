import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { print } from "../print.ts";
import { BRASS, CANVAS, CANVAS_RED, FACE, INK, IRON, IRON_WORN, KERB, LAMP_GLASS, MOON_SEA, MOON_SKIN, OAK, OAK_PALE, PAPER, RUST, SOOT, TIMBER } from "./colours.ts";

export const AXLE = 1.2;
export const MOON_ROUND = 4;

export function winch(a: Carver): void {
  for (const side of SIDES) {
    a.box([0.18, 1.6, 0.12], [side * 0.62, 0, 0.06], OAK, 0.02);
    for (const lean of SIDES) {
      a.tube([[side * 0.62, lean * 0.66, 0.1], [side * 0.62, lean * 0.09, AXLE + 0.02]], 0.05, IRON, 8);
      a.cylinder(0.035, 0.05, [side * 0.62, lean * 0.72, 0.11], IRON_WORN, 0.008, 6);
    }
    a.tube([[side * 0.62, -0.42, 0.52], [side * 0.62, 0.42, 0.52]], 0.024, IRON, 6);
    a.cylinder(0.12, 0.11, [side * 0.62 - 0.055, 0, AXLE], BRASS, 0.015, 18, { turn: [0, UP, 0] });
    a.at([side * 0.42, 0, AXLE], [0, UP, 0], () => {
      a.ring(0.4, 0.032, [0, 0, 0], RUST, 30, 8);
      a.cylinder(0.15, 0.06, [0, 0, -0.03], RUST, 0.01, 18);
      for (let i = 0; i < 6; i += 1) a.at([0, 0, 0], [0, 0, (i * TAU) / 6], () => a.box([0.27, 0.05, 0.035], [0.26, 0, 0], RUST, 0.008));
    });
  }
  a.cylinder(0.034, 1.64, [-0.86, 0, AXLE], IRON_WORN, 0.006, 12, { turn: [0, UP, 0] });
  a.cylinder(0.19, 0.8, [-0.4, 0, AXLE], OAK, 0.01, 18, { turn: [0, UP, 0] });
  for (let i = 0; i < 9; i += 1) a.at([(i - 4) * 0.084, 0, AXLE], [0, UP, 0], () => a.ring(0.225, 0.034, [0, 0, 0], i % 2 ? IRON : IRON_WORN, 18, 6));
  for (let i = 0; i < 18; i += 1) a.at([0.53, 0, AXLE], [(i / 18) * TAU, 0, 0], () => a.at([0, 0, 0.215], [0.5, 0, 0], () => a.box([0.045, 0.03, 0.07], [0, 0, 0], BRASS, 0.005)));
  a.cylinder(0.205, 0.045, [0.5075, 0, AXLE], BRASS, 0.008, 24, { turn: [0, UP, 0] });
  a.at([0.53, -0.36, AXLE + 0.2], [-0.5, 0, 0], () => a.box([0.05, 0.36, 0.05], [0, 0, 0], IRON_WORN, 0.01));
  a.at([0, -0.5, 0.62], [-0.45, 0, 0], () => {
    a.box([1.1, 0.025, 0.36], [0, 0, 0], BRASS, 0.008);
    for (const side of SIDES) for (const up of SIDES) a.ball(0.014, [side * 0.51, -0.014, up * 0.14], IRON, 1);
    for (let i = 0; i < 5; i += 1) a.cylinder(0.052, 0.006, [(i - 2) * 0.19, -0.014, 0.05 - Math.abs(i - 2) ** 2 * 0.026], i === 2 ? FACE : INK, 0, 18, { turn: [UP, 0, 0] });
    a.quad(0.86, 0.012, [0, -0.0145, -0.12], INK);
  });
}

export function crank(a: Carver): void {
  a.cylinder(0.062, 0.07, [-0.035, 0, 0], IRON_WORN, 0.01, 12, { turn: [0, UP, 0] });
  a.box([0.045, 0.06, 0.44], [0, 0, 0.21], IRON, 0.012);
  a.cylinder(0.022, 0.32, [-0.3, 0, 0.4], IRON_WORN, 0, 10, { turn: [0, UP, 0] });
  a.lathe([[0.03, 0], [0.043, 0.03], [0.036, 0.11], [0.044, 0.19], [0.03, 0.22]], [-0.29, 0, 0.4], OAK_PALE, 14, { turn: [0, UP, 0], smooth: 60 });
}

export function moon(a: Carver): void {
  a.ball(MOON_ROUND, [0, 0, 0], MOON_SKIN, 3, { glow: true });
  for (let i = 0; i < 19; i += 1) {
    const [turn, tilt, size] = [i * 2.4, Math.asin(1 - (2 * (i + 0.5)) / 19), 0.3 + a.random() * 0.85];
    const out = MOON_ROUND - size * 0.42;
    a.ball(size, [Math.cos(turn) * Math.cos(tilt) * out, Math.sin(turn) * Math.cos(tilt) * out, Math.sin(tilt) * out], blend(MOON_SEA, MOON_SKIN, a.random() * 0.6), 2, { glow: true, stretch: [0.55, 0.55, 0.55] });
  }
  for (let i = 0; i < 4; i += 1) a.ring(MOON_ROUND + 0.02, 0.055, [0, 0, 0], RUST, 48, 5, [UP, 0, (i * TAU) / 8]);
  a.ring(MOON_ROUND + 0.02, 0.07, [0, 0, 0], RUST, 48, 5);
  a.cylinder(0.75, 0.5, [0, 0, MOON_ROUND - 0.2], RUST, 0.08, 18);
  a.ring(0.55, 0.16, [0, 0, MOON_ROUND + 0.7], IRON, 20, 8, [UP, 0, 0]);
}

export function chain(a: Carver): void {
  for (let i = 0; i < 16; i += 1) a.at([0, 0, i * 1.45 + 0.9], [0, 0, i % 2 ? UP : 0], () => {
    const link = Array.from({ length: 15 }, (_, k): Vec => [Math.cos((k / 14) * TAU) * 0.4, 0, Math.sin((k / 14) * TAU) * 0.5 + Math.sign(Math.round(Math.sin((k / 14) * TAU) * 9)) * 0.42]);
    a.tube(link.slice(0, 14), 0.13, i % 3 ? IRON_WORN : RUST, 6, { smooth: 60, isClosed: true });
  });
}

export function lamp(a: Carver): void {
  a.lathe([[0.2, 0], [0.2, 0.07], [0.12, 0.12], [0.14, 0.2], [0.075, 0.42], [0.09, 0.47], [0.05, 0.55], [0.04, 2.4], [0.075, 2.44], [0.075, 2.5], [0.03, 2.56], [0.1, 2.64]], [0, 0, 0], IRON, 14, { smooth: 40 });
  a.tube([[-0.28, 0, 2.3], [0.28, 0, 2.3]], 0.016, IRON, 6);
  a.lathe([[0.075, 0], [0.14, 0.4]], [0, 0, 2.65], LAMP_GLASS, 6, { glow: true, isOpen: true });
  for (let i = 0; i < 6; i += 1) a.tube([[Math.cos((i / 6) * TAU) * 0.09, Math.sin((i / 6) * TAU) * 0.09, 2.64], [Math.cos((i / 6) * TAU) * 0.158, Math.sin((i / 6) * TAU) * 0.158, 3.06]], 0.011, IRON, 4);
  a.lathe([[0.21, 0], [0.19, 0.03], [0.1, 0.14], [0.05, 0.16], [0.05, 0.22], [0.02, 0.24], [0.012, 0.36]], [0, 0, 3.05], IRON, 12, { smooth: 40 });
}

const envelope = (a: Carver, at: Vec, turn: Vec, isSealed: boolean): void => a.at(at, turn, () => {
  a.box([0.22, 0.006, 0.14], [0, 0, 0], blend(PAPER, OAK_PALE, a.random() * 0.4));
  a.quad(0.07, 0.007, [0.01, -0.0035, -0.012], INK);
  a.box([0.03, 0.002, 0.035], [0.085, -0.0035, 0.045], isSealed ? CANVAS_RED : BRASS);
});

export function crate(a: Carver): void {
  for (const [turn, across] of [[0, 0.8], [UP, 0.56], [Math.PI, 0.8], [-UP, 0.56]] as const) a.at([0, 0, 0], [0, 0, turn], () => {
    for (let i = 0; i < 3; i += 1) a.box([across, 0.025, 0.13], [0, -(1.36 - across) / 2, 0.1 + i * 0.15], blend(OAK, OAK_PALE, a.random() * 0.7), 0.006);
    for (const side of SIDES) a.box([0.05, 0.035, 0.45], [side * (across / 2 - 0.05), -(1.36 - across) / 2 - 0.025, 0.235], OAK, 0.006);
  });
  a.box([0.76, 0.52, 0.03], [0, 0, 0.05], OAK);
  for (let i = 0; i < 22; i += 1) envelope(a, [(i % 3 - 1) * 0.24 + (a.random() - 0.5) * 0.03, (Math.floor(i / 3) / 7 - 0.5) * 0.42, 0.42 + a.random() * 0.06], [-0.25 + a.random() * 0.3, (a.random() - 0.5) * 0.3, 0], i % 4 === 0);
}

export function stall(a: Carver): void {
  for (const side of SIDES) {
    a.box([0.07, 0.07, 2.35], [side * 1.12, -0.6, 1.175], OAK, 0.01);
    a.box([0.07, 0.07, 2.75], [side * 1.12, 0.55, 1.375], OAK, 0.01);
    a.tube([[side * 1.12, -0.6, 0.5], [side * 1.12, 0.55, 0.86]], 0.03, OAK, 5);
  }
  for (let i = 0; i < 4; i += 1) a.box([2.4, 0.27, 0.04], [0, -0.44 + i * 0.285, 0.92], blend(OAK, OAK_PALE, a.random() * 0.8), 0.008);
  a.box([2.3, 0.03, 0.44], [0, -0.55, 0.7], OAK, 0.008);
  for (let i = 0; i < 10; i += 1) {
    const [x, color] = [(i - 4.5) * 0.27, i % 2 ? CANVAS : CANVAS_RED];
    a.sheet([-0.95, -0.6, 0, 0.62].map((y, k): Vec[] => [-0.135, 0.135].map((edge) => [x + edge, y, 2.3 + k * 0.17 - (k === 1 || k === 2 ? 0.05 : 0)])), [0, 0, 0], () => ({ color }), 60);
    a.box([0.262, 0.012, 0.17], [x, -0.95, 2.215], color, 0);
  }
  for (let i = 0; i < 3; i += 1) for (let k = 0; k < 9; k += 1) envelope(a, [(i - 1) * 0.72 + (a.random() - 0.5) * 0.06, -0.28 + (a.random() - 0.5) * 0.1, 0.95 + k * 0.0075], [UP, 0, (a.random() - 0.5) * 0.5], k % 3 === 0);
  for (let i = 0; i < 7; i += 1) {
    a.tube([[(i - 3) * 0.31, 0.5, 2.62], [(i - 3) * 0.31, 0.49, 1.95 + (i % 3) * 0.1]], 0.004, IRON, 4);
    envelope(a, [(i - 3) * 0.31, 0.47, 1.88 + (i % 3) * 0.1], [0, 0, (a.random() - 0.5) * 0.6], i % 2 === 0);
  }
  a.box([1.7, 0.035, 0.26], [0, -0.64, 0.72], TIMBER, 0.01);
  print(a, "LETTERS TO NOBODY", 0.085, [0, -0.6585, 0.72], FACE, [0, 0, 0], 0.014);
}

export function bench(a: Carver): void {
  for (const side of SIDES) {
    a.tube([[side * 0.72, -0.3, 0], [side * 0.72, -0.22, 0.42], [side * 0.72, 0.16, 0.42], [side * 0.72, 0.3, 0.92]], 0.026, IRON, 7);
    a.tube([[side * 0.72, 0.16, 0.42], [side * 0.72, 0.28, 0]], 0.026, IRON, 7);
    a.tube([[side * 0.72, -0.24, 0.42], [side * 0.72, -0.24, 0.64], [side * 0.72, 0.2, 0.66]], 0.02, IRON, 7);
  }
  for (let i = 0; i < 4; i += 1) a.box([1.7, 0.095, 0.032], [0, -0.2 + i * 0.112, 0.455], blend(OAK, OAK_PALE, a.random() * 0.6), 0.008);
  for (let i = 0; i < 3; i += 1) a.at([0, 0.2 + i * 0.045, 0.6 + i * 0.125], [-0.35, 0, 0], () => a.box([1.7, 0.03, 0.095], [0, 0, 0], blend(OAK, OAK_PALE, a.random() * 0.6), 0.008));
  a.box([0.52, 0.2, 0.36], [0.42, 0, 0.65], RUST, 0.03);
  for (const side of SIDES) a.box([0.045, 0.21, 0.37], [0.42 + side * 0.17, 0, 0.65], OAK_PALE, 0.006);
  a.tube([[0.34, -0.02, 0.83], [0.36, -0.02, 0.88], [0.48, -0.02, 0.88], [0.5, -0.02, 0.83]], 0.012, IRON, 6);
}

export function bell(a: Carver): void {
  a.at([0, 0, 0.86], [1.2, 0.35, 0], () => {
    a.lathe([[0.03, 1.66], [0.38, 1.62], [0.52, 1.46], [0.58, 1.1], [0.68, 0.6], [0.88, 0.18], [1.02, 0], [0.94, 0], [0.8, 0.2], [0.6, 0.6], [0.5, 1.1], [0.42, 1.44], [0.03, 1.5]], [0, 0, -0.8], BRASS, 30, { smooth: 50 });
    for (const [round, up] of [[0.945, 0.12], [0.715, 0.55], [0.6, 1.1]] as const) a.ring(round, 0.022, [0, 0, up - 0.8], blend(BRASS, SOOT, 0.35), 34, 6);
    a.tube([[0, 0, 0.7], [0.1, 0.16, 0.1], [0.16, 0.3, -0.62]], 0.045, IRON, 8);
    a.ball(0.15, [0.17, 0.32, -0.7], IRON, 2);
    a.box([0.16, 0.34, 0.3], [0, 0, 0.94], IRON, 0.05);
    a.tube([[0.97, 0.2, -0.79], [0.87, 0.18, -0.55], [0.8, 0.27, -0.3], [0.69, 0.19, -0.1]], 0.012, SOOT, 5);
  });
  for (let i = 0; i < 11; i += 1) {
    const [angle, away] = [i * 2.3, 0.95 + a.random() * 0.7];
    a.at([Math.cos(angle) * away, Math.sin(angle) * away, 0.06], [a.random(), a.random(), a.random() * 3], () => a.box([0.16 + a.random() * 0.22, 0.14 + a.random() * 0.16, 0.12], [0, 0, 0], KERB, 0.02));
  }
}
