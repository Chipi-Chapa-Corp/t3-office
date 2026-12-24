import type { Carver } from "../carver.ts";
import { paper } from "../paper.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, CRUST, IRON, OAK, SIDES, STEEL, TAU, UP, WALNUT } from "../shopJoinery.ts";
import { bun } from "./breads.ts";

const [SACKING, PRINT, FLOUR, TIN, ENAMEL] = [0xe3d3b2, 0x3f6a7a, 0xfaf5ea, 0xc3c9cc, 0x4f8a86];

export function flourSack(a: Carver, at: Vec, turn: number, isOpen: boolean): void {
  const [half, deep, high] = [0.135, 0.095, isOpen ? 0.25 : 0.3];
  const levels = isOpen ? [[0, 0.8], [0.06, 0.97], [0.4, 1.05], [0.75, 1], [0.92, 0.93], [1, 1], [0.95, 1.1], [0.84, 1.08]] as const : [[0, 0.8], [0.06, 0.97], [0.4, 1.06], [0.78, 1], [0.92, 0.86], [1, 0.8]] as const;
  const sides = 24;
  a.at(at, [0, 0, turn], () => {
    paper(a, levels.map(([up, wide], row) => Array.from({ length: sides + 1 }, (_, i): Vec => {
      const angle = (i / sides) * TAU;
      const [x, y] = [Math.cos(angle), Math.sin(angle)].map((side) => Math.sign(side) * Math.abs(side) ** 0.55) as [number, number];
      const isPinched = !isOpen && row > 3;
      const crease = 1 + 0.02 * Math.sin(i * 2.3 + row);
      return [x * half * (isPinched ? 1.02 : wide) * crease, y * deep * (isPinched ? (row === 5 ? 0.1 : 0.55) : wide) * crease, up * high];
    })), (row) => ({ color: isOpen && row > 4 ? blend(SACKING, FLOUR, 0.4) : SACKING }), 75);
    a.write("FLOUR", 0.05, [0, -deep * 1.075, high * 0.5], PRINT, [0, 0, 0], 0.0022);
    for (const up of [0.27, 0.7]) a.box([0.19, 0.003, 0.006], [0, -deep * 1.06, high * up], PRINT);
    if (!isOpen) {
      for (let i = 0; i < 13; i += 1) a.box([0.012, 0.022, 0.003], [-0.12 + i * 0.02, 0, high - 0.014], PRINT, 0, { turn: [0, 0.3, 0] });
      return;
    }
    a.lathe([[1, 0], [0.7, 0.03], [0.35, 0.05], [0, 0.056]], [0, 0, high * 0.86], FLOUR, 20, { stretch: [half * 0.93, deep * 0.93, 1], smooth: 80, isOpen: true });
    a.at([0.045, -0.01, high * 0.86 + 0.066], [0.5, 0.55, 0.5], () => a.good("tool", () => {
      a.lathe([[0.026, -0.04], [0.031, 0], [0.033, 0.055], [0.0315, 0.055], [0.029, 0], [0.024, -0.036], [0, -0.038]], [0, 0, 0], STEEL, 16, { smooth: 40 });
      a.tube([[0, 0, -0.036], [0, 0, -0.13]], 0.009, WALNUT, 9);
      a.ball(0.012, [0, 0, -0.132], WALNUT, 2);
    }));
  });
}

export function rollingPins(a: Carver, [x, y, z]: Vec): void {
  a.at([x, y, z], [0, 0, 0], () => {
    a.lathe([[0.058, 0], [0.068, 0.006], [0.072, 0.09], [0.066, 0.15], [0.072, 0.162], [0.069, 0.168], [0.061, 0.15], [0.06, 0.02], [0, 0.018]], [0, 0, 0], CREAM, 24, { smooth: 50, foot: ENAMEL });
    for (const [i, [turn, tilt]] of ([[0.4, 0.13], [2.6, 0.15], [4.5, 0.11]] as const).entries()) a.at([Math.cos(turn) * 0.016, Math.sin(turn) * 0.016, 0.03], [-Math.sin(turn) * tilt, Math.cos(turn) * tilt, 0], () => {
      if (i < 2) a.good("tool", () => {
        const wood = i ? blend(OAK, CREAM, 0.3) : blend(OAK, WALNUT, 0.3);
        a.lathe([[0.009, 0], [0.013, 0.02], [0.009, 0.05], [0.021, 0.055], [0.023, 0.065], [0.023, 0.26], [0.021, 0.27], [0.009, 0.275], [0.013, 0.305], [0.009, 0.33], [0, 0.332]], [0, 0, 0], wood, 14, { smooth: 40 });
      });
      else a.good("tool", () => {
        a.tube([[0, 0, 0], [0, 0, 0.17]], 0.008, STEEL, 9);
        for (let k = 0; k < 5; k += 1) {
          const [cos, sin] = [Math.cos((k / 5) * Math.PI), Math.sin((k / 5) * Math.PI)];
          a.tube([[0.004, 0.17], [0.024, 0.22], [0.034, 0.275], [0.02, 0.32], [0, 0.332], [-0.02, 0.32], [-0.034, 0.275], [-0.024, 0.22], [-0.004, 0.17]].map(([out, up]): Vec => [cos * out!, sin * out!, up!]), 0.0016, STEEL, 4);
        }
      });
    });
  });
}

export function kitchenScale(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => {
    a.box([0.2, 0.15, 0.03], [0, 0, 0.022], ENAMEL, 0.01);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.012, 0.008, [x * 0.08, y * 0.055, 0], IRON, 0.002, 10);
    a.box([0.15, 0.1, 0.13], [0, 0.005, 0.1], ENAMEL, 0.03, { taper: 0.72 });
    a.lathe([[0.056, 0], [0.058, 0.008], [0.05, 0.011], [0, 0.011]], [0, -0.044, 0.105], CREAM, 26, { turn: [UP, 0, 0], smooth: 40 });
    a.ring(0.055, 0.005, [0, -0.054, 0.105], BRASS, 26, 6, [UP, 0, 0]);
    for (let i = 0; i < 12; i += 1) a.box([0.0024, 0.002, i % 3 ? 0.006 : 0.011], [Math.sin((i / 12) * TAU) * 0.041, -0.0565, 0.105 + Math.cos((i / 12) * TAU) * 0.041], IRON, 0, { turn: [0, (i / 12) * TAU, 0] });
    a.box([0.0032, 0.002, 0.036], [0.012, -0.058, 0.116], 0xc8473c, 0, { turn: [0, 0.8, 0] });
    a.cylinder(0.006, 0.004, [0, -0.0555, 0.105], BRASS, 0.001, 10, { turn: [UP, 0, 0] });
    a.cylinder(0.014, 0.03, [0, 0.005, 0.16], STEEL, 0.002, 12);
    a.lathe([[0.03, 0], [0.09, 0.008], [0.115, 0.032], [0.119, 0.034], [0.116, 0.039], [0.088, 0.014], [0, 0.007]], [0, 0.005, 0.188], BRASS, 30, { smooth: 50 });
  });
  bun(a, [at[0], at[1] + 0.005, at[2] + 0.196], CRUST[2], "seeds");
}

export function cakeTins(a: Carver, [x, y, z]: Vec): void {
  for (const [i, radius] of [0.108, 0.09, 0.072].entries()) a.at([x + i * 0.004, y - i * 0.003, z + 0.057 * (i + 1)], [Math.PI, 0, i], () => a.good("tin", () => {
    a.lathe([[radius * 0.96, 0], [radius, 0.004], [radius, 0.05], [radius + 0.004, 0.053], [radius + 0.001, 0.057], [radius - 0.004, 0.052], [radius - 0.005, 0.006], [0, 0.005]], [0, 0, 0], i === 1 ? blend(TIN, 0xc98a6a, 0.45) : TIN, 28, { smooth: 35 });
    a.box([0.01, 0.012, 0.026], [radius + 0.004, 0, 0.03], STEEL, 0.003);
    a.tube([[radius + 0.01, -0.012, 0.032], [radius + 0.016, 0, 0.03], [radius + 0.01, 0.014, 0.036]], 0.0024, STEEL, 6);
  }));
}

export function tongs(a: Carver, at: Vec, turn: number): void {
  a.at(at, [0, 0, turn], () => a.good("tool", () => {
    for (const side of SIDES) {
      a.box([0.17, 0.0035, 0.014], [0, side * 0.017, 0.012], STEEL, 0.001, { turn: [0, 0, side * -0.13] });
      a.lathe([[0.004, -0.02], [0.016, -0.008], [0.017, 0.01], [0.006, 0.024]], [0.098, side * 0.006, 0.01], STEEL, 10, { turn: [0, UP, 0], stretch: [0.4, 1, 1], smooth: 60 });
    }
    a.cylinder(0.0135, 0.016, [-0.09, 0, 0.004], IRON, 0.003, 12);
  }));
}
