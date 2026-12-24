import { Carver } from "../../carver.ts";
import type { Vec } from "../../sculptor.ts";
import { BRASS, CREAM, IRON, PAINTED, SIDES, turned, UP, WHITE } from "../../shopJoinery.ts";
import { FACING, screw, WORN } from "./hallCraft.ts";

const LEAF = { thick: 0.045, h: 2.02, stile: 0.11, lock: 0.2, kick: 0.22, panel: 0.012 } as const;

function doorKnob(a: Carver, y: number): void {
  turned(a, [[0.034, 0], [0.032, 0.006], [0.014, 0.01], [0.011, 0.026], [0.016, 0.034], [0.029, 0.046], [0.031, 0.06], [0.022, 0.073], [0, 0.076]], [0, y, 1.02], BRASS, 26, { turn: FACING });
}

function hangKnob(a: Carver, x: number, thick: number): void {
  for (const out of [1, -1] as const) {
    a.at([x, thick / 2 - (out * thick) / 2, 0], [0, 0, out > 0 ? 0 : Math.PI], () => {
      a.box([0.062, 0.006, 0.22], [0, -0.003, 0.98], BRASS, 0.003);
      doorKnob(a, -0.006);
      a.cylinder(0.008, 0.003, [0, -0.006, 0.925], IRON, 0, 14, { turn: FACING });
      a.box([0.005, 0.003, 0.018], [0, -0.0075, 0.914], IRON);
      for (const z of [0.885, 1.075]) screw(a, 0, -0.006, z);
    });
  }
}

function panels(a: Carver, w: number): void {
  const wide = (w - LEAF.stile * 3) / 2;
  for (const side of SIDES) for (const [from, to] of [[LEAF.kick, 0.84], [0.84 + LEAF.lock, LEAF.h - LEAF.stile]] as const) {
    const [x, z, h] = [w / 2 + side * (wide / 2 + LEAF.stile / 2), (from + to) / 2, to - from];
    a.box([wide, 0.003, h], [x, -0.0015, z], 0x8f8f8f, 0, PAINTED);
    for (const edge of SIDES) {
      a.box([wide + 0.024, 0.014, 0.018], [x, -0.007, z + (edge * h) / 2], WHITE, 0.006, PAINTED);
      a.box([0.018, 0.014, h], [x + (edge * wide) / 2, -0.007, z], WHITE, 0.006, PAINTED);
    }
    a.box([wide - 0.055, LEAF.panel, h - 0.055], [x, -LEAF.panel / 2, z], WHITE, 0.0058, PAINTED);
  }
}

function doorLeaf(a: Carver, w: number): void {
  a.box([w - 0.006, LEAF.thick, LEAF.h - 0.006], [w / 2, LEAF.thick / 2, LEAF.h / 2], WHITE, 0.004, PAINTED);
  panels(a, w);
  a.at([w, LEAF.thick, 0], [0, 0, Math.PI], () => panels(a, w));
  for (const z of [0.22, 1.02, 1.8]) {
    a.cylinder(0.008, 0.1, [0, LEAF.thick / 2, z - 0.05], BRASS, 0.002, 12);
    for (const at of [z - 0.055, z + 0.05]) a.ball(0.0085, [0, LEAF.thick / 2, at], WORN, 1);
  }
  hangKnob(a, w - 0.075, LEAF.thick);
}

export function flatDoor(): Carver {
  const a = new Carver(9109, 0.12);
  doorLeaf(a, 0.86);
  a.cylinder(0.013, 0.006, [0.43, 0, 1.52], BRASS, 0.002, 20, { turn: FACING });
  a.cylinder(0.007, 0.008, [0.43, 0, 1.52], IRON, 0.001, 14, { turn: FACING });
  a.box([0.11, 0.006, 0.04], [0.43, -0.003, 0.94], BRASS, 0.003);
  a.box([0.09, 0.003, 0.026], [0.43, -0.007, 0.94], CREAM);
  a.cylinder(0.024, 0.01, [0.43, 0, 1.24], BRASS, 0.004, 24, { turn: FACING });
  a.box([0.044, 0.007, 0.014], [0.43, -0.013, 1.24], WORN, 0.003, { turn: [0, 0.5, 0] });
  return a;
}

export function frontDoor(): Carver {
  const a = new Carver(9113, 0.12);
  const middle = 0.52;
  doorLeaf(a, 1.04);
  for (const [out, y] of [[0, 0], [Math.PI, LEAF.thick]] as const) a.at([middle, y, 0], [0, 0, out], () => {
    a.box([0.28, 0.006, 0.075], [0, -0.003, 0.94], BRASS, 0.003);
    a.box([0.235, 0.007, 0.046], [0, -0.011, 0.942], WORN, 0.003, { turn: [-0.1, 0, 0] });
    a.tube([[-0.118, -0.009, 0.967], [0.118, -0.009, 0.967]], 0.0045, BRASS, 8);
    for (const side of SIDES) screw(a, side * 0.129, -0.006, 0.94);
    a.box([0.98, 0.003, 0.15], [0, -0.0015, 0.095], BRASS, 0.001);
    for (const x of [-0.46, 0, 0.46]) for (const z of [0.035, 0.155]) screw(a, x, -0.003, z);
  });
  turned(a, [[0.034, 0], [0.036, 0.006], [0.026, 0.014], [0.012, 0.02], [0, 0.022]], [middle, 0, 1.42], BRASS, 26, { turn: FACING });
  a.ring(0.052, 0.0085, [middle, -0.028, 1.37], WORN, 30, 10, [UP, 0, 0]);
  a.ball(0.014, [middle, -0.028, 1.318], BRASS, 2);
  a.cylinder(0.018, 0.012, [middle, 0, 1.316], BRASS, 0.004, 18, { turn: FACING });
  a.cylinder(0.078, 0.006, [middle, 0, 1.63], 0xf4efe2, 0.002, 36, { turn: FACING });
  a.cylinder(0.07, 0.003, [middle, -0.006, 1.63], 0x2f4468, 0.001, 36, { turn: FACING });
  a.write("63", 0.07, [middle, -0.0105, 1.63], CREAM, [0, 0, 0], 0.0062);
  const chain: readonly Vec[] = [[0.99, 0.055, 1.24], [0.93, 0.062, 1.2], [0.86, 0.062, 1.19], [0.8, 0.055, 1.24]];
  chain.slice(1).forEach(([x, y, z], i) => {
    const [px, py, pz] = chain[i]!;
    for (let k = 0; k < 4; k += 1) a.ring(0.007, 0.002, [px + ((x - px) * (k + 0.5)) / 4, py + ((y - py) * (k + 0.5)) / 4, pz + ((z - pz) * (k + 0.5)) / 4], WORN, 10, 5, [k % 2 ? UP : 0.3, 0, 0]);
  });
  for (const x of [0.8, 0.99]) a.box([0.05, 0.008, 0.03], [x, LEAF.thick + 0.004, 1.245], BRASS, 0.003);
  return a;
}
