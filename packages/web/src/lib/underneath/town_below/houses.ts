import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { SIDES, TAU, UP } from "../../world/shopJoinery.ts";
import { BRASS, BRICK, BRICK_DARK, COPPER, FACE, INK, IRON, KERB, OAK, PANE, PLASTER, PLASTER_DAMP, SETT_WORN, SLATE, SLATE_LIT, SOOT, TIMBER } from "./colours.ts";
import type { Tower } from "./shadows.ts";
import { print } from "../print.ts";
import { TOWERS } from "./townPlan.ts";

function casement(a: Carver, [x, y, z]: Vec, wide: number, high: number, isLit: boolean): void {
  a.box([wide + 0.16, 0.1, high + 0.16], [x, y, z], TIMBER, 0.018);
  a.box([wide, 0.03, high], [x, y - 0.045, z], isLit ? PANE : SOOT, 0, isLit ? { glow: true } : {});
  a.box([0.035, 0.05, high], [x, y - 0.055, z], TIMBER);
  for (const up of [-0.17, 0.17]) a.box([wide, 0.045, 0.028], [x, y - 0.055, z + high * up], TIMBER);
  a.box([wide + 0.28, 0.2, 0.06], [x, y - 0.07, z - high / 2 - 0.1], KERB, 0.012);
  for (const side of SIDES) a.at([x + side * (wide / 2 + 0.24), y - 0.05, z], [0, 0, side * 0.2], () => {
    a.box([0.3, 0.035, high + 0.06], [0, 0, 0], COPPER, 0.008);
    for (const up of [-0.3, 0, 0.3]) a.box([0.22, 0.05, 0.05], [0, 0, high * up], blend(COPPER, SOOT, 0.4), 0.008);
  });
}

function door(a: Carver, x: number, front: number): void {
  a.box([1.02, 0.12, 2.12], [x, front, 1.5], TIMBER, 0.02);
  for (let i = 0; i < 4; i += 1) a.box([0.19, 0.05, 1.88], [x + (i - 1.5) * 0.205, front - 0.07, 1.46], blend(OAK, SOOT, a.random() * 0.5), 0.01);
  for (const z of [0.85, 2.05]) a.box([0.74, 0.02, 0.06], [x - 0.04, front - 0.102, z], IRON, 0.006);
  a.ball(0.038, [x + 0.31, front - 0.13, 1.42], BRASS, 2);
  a.box([0.16, 0.012, 0.045], [x, front - 0.102, 1.55], BRASS, 0.004);
  a.box([1.3, 0.5, 0.18], [x, front - 0.24, 0.32], KERB, 0.03);
  a.box([1.6, 0.36, 0.17], [x, front - 0.38, 0.085], KERB, 0.03);
  a.at([x, front - 0.3, 2.78], [0.42, 0, 0], () => a.box([1.36, 0.72, 0.07], [0, 0, 0], SLATE_LIT, 0.012));
  for (const side of SIDES) a.tube([[x + side * 0.56, front - 0.04, 2.25], [x + side * 0.56, front - 0.5, 2.6]], 0.028, TIMBER, 5);
}

export const house = (wide: number, high: number, lit: readonly boolean[]) => (a: Carver): void => {
  const deep = 3.6;
  const [front, jetty] = [-deep / 2, 0.24];
  const [middle, top] = [high * 0.56 + 0.4, high + 0.36];
  a.box([wide + 0.18, deep + 0.18, 0.5], [0, 0, 0.25], KERB, 0.04);
  a.box([wide, deep, middle - 0.4], [0, 0, (middle + 0.4) / 2], PLASTER_DAMP);
  a.box([wide + jetty * 2, deep + jetty * 2, top - middle], [0, 0, (middle + top) / 2], PLASTER);
  for (const z of [middle, top]) a.box([wide + jetty * 2 + 0.1, deep + jetty * 2 + 0.1, 0.18], [0, 0, z], TIMBER, 0.025);
  for (let i = 0; i < 7; i += 1) a.box([0.13, 0.34, 0.13], [(i / 6 - 0.5) * (wide + 0.2), front - 0.16, middle - 0.15], TIMBER, 0.015);
  for (const [turn, across, out] of [[0, wide, deep], [UP, deep, wide], [-UP, deep, wide]] as const) a.at([0, 0, 0], [0, 0, turn], () => {
    const [low, up] = [-out / 2 - 0.02, -out / 2 - jetty - 0.02];
    for (const side of SIDES) {
      a.box([0.17, 0.1, middle - 0.5], [side * (across / 2 - 0.07), low, middle / 2 + 0.2], TIMBER, 0.014);
      a.box([0.17, 0.1, top - middle], [side * (across / 2 + jetty - 0.07), up, (middle + top) / 2], TIMBER, 0.014);
      a.tube([[side * (across / 2 + 0.05), up, middle + 0.1], [side * 0.86, up, top - 0.1]], 0.065, TIMBER, 4);
    }
    casement(a, [0, up - 0.02, (middle + top) / 2 + 0.05], 0.72, Math.min(1.05, top - middle - 0.75), lit[turn === 0 ? 0 : turn > 0 ? 1 : 2]!);
    if (turn !== 0) casement(a, [across * 0.1, low, middle * 0.5 + 0.3], 0.62, 0.86, false);
  });
  door(a, -wide * 0.2, front);
  casement(a, [wide * 0.25, front - 0.02, middle * 0.5 + 0.35], 0.6, 0.86, false);
  a.tube([[wide / 2 + jetty + 0.09, front - jetty, top], [wide / 2 + jetty + 0.09, front - jetty, middle], [wide / 2 + 0.1, front - 0.06, middle - 0.35], [wide / 2 + 0.1, front - 0.06, 0.1]], 0.05, IRON, 7);
  const [eaves, ridge] = [top + 0.06, top + 0.06 + wide * 0.72];
  const slope = Math.atan2(ridge - eaves, wide / 2 + 0.5);
  const courses = 9;
  const run = Math.hypot(ridge - eaves, wide / 2 + 0.5) / courses;
  for (const side of SIDES) for (let row = 0; row < courses; row += 1) {
    const share = (row + 0.5) / courses;
    for (let i = 0; i < 5; i += 1) a.at([side * (wide / 2 + 0.5) * (1 - share), ((i + 0.5 + (row % 2) * 0.12) / 5 - 0.52) * (deep + 0.9), eaves + (ridge - eaves) * share + 0.05], [0, side * (slope - 0.05), 0], () => a.box([run + 0.05, (deep + 0.9) / 5 - 0.02, 0.07], [0, 0, a.random() * 0.02], blend(SLATE, SLATE_LIT, a.random())));
  }
  a.tube([[0, -deep / 2 - 0.47, ridge + 0.08], [0, deep / 2 + 0.47, ridge + 0.08]], 0.09, SLATE_LIT, 7);
  for (const side of SIDES) a.plate([[-wide / 2 - 0.24, 0], [wide / 2 + 0.24, 0], [0, ridge - eaves - 0.2]], 0.12, [0, side * (deep / 2 + 0.14) + 0.06, eaves], PLASTER, 0, { turn: [UP, 0, 0] });
  casement(a, [0, front - 0.25, eaves + (ridge - eaves) * 0.32], 0.42, 0.5, lit[3]!);
  const stack: Vec = [wide * 0.24, 0.6, ridge - 0.35];
  for (let i = 0; i < 6; i += 1) a.box([0.62, 0.62, 0.23], [stack[0], stack[1], stack[2] - 0.5 + i * 0.245], blend(BRICK, BRICK_DARK, a.random()), 0.012);
  a.box([0.78, 0.78, 0.13], [stack[0], stack[1], stack[2] + 0.92], KERB, 0.02);
  for (const side of SIDES) a.lathe([[0.11, 0], [0.09, 0.3], [0.115, 0.32], [0.07, 0.33], [0.06, 0]], [stack[0] + side * 0.17, stack[1], stack[2] + 0.98], BRICK, 9, { smooth: 40 });
};

function shaft(a: Carver, { round, high }: Tower, color: number, dark: number): void {
  const courses = Math.round(high / 0.62);
  a.cylinder(round + 0.12, 0.42, [0, 0, 0], KERB, 0.05, 16);
  for (let i = 0; i < courses; i += 1) a.cylinder(round * (1 - (i / courses) * 0.1), high / courses - 0.02, [0, 0, (i * high) / courses], blend(color, dark, a.random() * 0.8), 0.02, 14);
  for (let i = 1; i < 4; i += 1) a.ring(round * 0.98, 0.075, [0, 0, (high * i) / 4], KERB, 18, 6);
  for (let i = 0; i < 4; i += 1) a.box([0.16, 0.06, 0.62], [Math.sin(i * 2.1) * round * 0.95, -Math.cos(i * 2.1) * round * 0.95, high * (0.2 + i * 0.2)], SOOT, 0, { turn: [0, 0, i * 2.1] });
}

export function clock(a: Carver): void {
  const { round, high } = TOWERS.clock;
  shaft(a, { ...TOWERS.clock, high: high - 4.3 }, PLASTER, PLASTER_DAMP);
  a.box([round * 2, round * 2, 2.3], [0, 0, high - 3.15], PLASTER, 0.05);
  for (const side of SIDES) for (const back of SIDES) a.box([0.2, 0.2, 2.3], [side * round, back * round, high - 3.15], KERB, 0.03);
  for (let i = 0; i < 4; i += 1) a.at([0, 0, high - 3.1], [0, 0, i * UP], () => {
    a.cylinder(0.56, 0.06, [0, -round - 0.05, 0], FACE, 0.01, 28, { turn: [UP, 0, 0], glow: true });
    a.ring(0.59, 0.05, [0, -round - 0.05, 0], BRASS, 30, 6, [UP, 0, 0]);
    for (let hour = 0; hour < 12; hour += 1) a.at([Math.sin((hour / 12) * TAU) * 0.45, -round - 0.125, Math.cos((hour / 12) * TAU) * 0.45], [0, (hour / 12) * TAU, 0], () => a.box([hour % 3 ? 0.026 : 0.045, 0.02, hour % 3 ? 0.08 : 0.15], [0, 0, 0], INK));
    for (const [angle, long, wide] of [[-1.05, 0.3, 0.05], [0.52, 0.44, 0.034]] as const) a.at([0, -round - 0.14, 0], [0, angle, 0], () => a.box([wide, 0.016, long], [0, 0, long / 2 - 0.05], INK));
  });
  a.box([round * 2 + 0.44, round * 2 + 0.44, 0.18], [0, 0, high - 1.95], KERB, 0.03);
  a.lathe([[round + 0.3, 0], [round * 0.62, 0.7], [0.09, 1.7], [0.02, 1.86]], [0, 0, high - 1.86], SLATE, 8, {});
}

export function steeple(a: Carver): void {
  const { round, high } = TOWERS.steeple;
  shaft(a, { ...TOWERS.steeple, high: high - 6.5 }, KERB, PLASTER_DAMP);
  for (let i = 0; i < 8; i += 1) a.box([0.17, 0.17, 1.7], [Math.cos((i / 8) * TAU) * round * 0.86, Math.sin((i / 8) * TAU) * round * 0.86, high - 5.7], KERB, 0.02);
  a.lathe([[round + 0.14, 0], [round + 0.1, 0.16], [round * 0.7, 0.9], [0.05, 4.6], [0.01, 4.8]], [0, 0, high - 4.85], SLATE, 8, {});
  a.ring(0.17, 0.022, [0, 0, high - 0.1], BRASS, 18, 5, [UP, 0, 0]);
}

export function chimney(a: Carver): void {
  const { round, high } = TOWERS.chimney;
  shaft(a, TOWERS.chimney, BRICK, BRICK_DARK);
  a.lathe([[round * 0.95, 0], [round, 0.1], [round, 0.42], [round * 0.72, 0.46], [round * 0.7, 0.1]], [0, 0, high - 0.45], SOOT, 14, { smooth: 40 });
  for (let i = 0; i < 9; i += 1) a.ring(0.17, 0.02, [0, -round - 0.06, 0.9 + i * 0.95], IRON, 10, 5);
}

export function gate(a: Carver): void {
  for (const side of SIDES) for (let i = 0; i < 6; i += 1) a.box([0.98 + (i % 2) * 0.12, 1.1 + (i % 2) * 0.08, 0.72], [side * 1.98, 0, 0.36 + i * 0.735], blend(KERB, PLASTER_DAMP, a.random() * 0.7), 0.05);
  for (let i = 0; i < 5; i += 1) a.box([1.08, 1.3, 0.8], [(i - 2) * 1.1, 0, 4.84], blend(KERB, PLASTER_DAMP, a.random() * 0.6), 0.05);
  a.box([5.9, 1.55, 0.2], [0, 0, 5.36], SETT_WORN, 0.05);
  a.box([5.2, 1.35, 0.16], [0, 0, 5.54], KERB, 0.04);
  a.box([2.9, 0.1, 4.5], [0, 1.1, 2.25], SOOT);
  for (const side of SIDES) a.box([0.1, 1.1, 4.5], [side * 1.46, 0.6, 2.25], SOOT);
  print(a, "0000001", 0.4, [0, -0.656, 4.84], INK, [0, 0, 0], 0.05);
}

export function drawers(a: Carver): void {
  a.box([2.88, 0.14, 4.3], [0, 0.14, 2.2], SOOT);
  for (let row = 0; row < 7; row += 1) for (let column = 0; column < 4; column += 1) a.at([(column - 1.5) * 0.7, a.random() < 0.18 ? -0.15 : 0, 0.36 + row * 0.6], [0, 0, 0], () => {
    a.box([0.66, 0.24, 0.56], [0, 0, 0], blend(OAK, TIMBER, a.random()), 0.02);
    a.box([0.54, 0.02, 0.43], [0, -0.125, 0], blend(OAK, BRICK, a.random() * 0.4), 0.008);
    a.ring(0.055, 0.012, [0, -0.155, -0.08], BRASS, 12, 5, [UP, 0, 0]);
    a.box([0.26, 0.012, 0.12], [0, -0.139, 0.09], BRASS, 0.003);
    a.box([0.22, 0.012, 0.08], [0, -0.143, 0.09], FACE);
  });
}
