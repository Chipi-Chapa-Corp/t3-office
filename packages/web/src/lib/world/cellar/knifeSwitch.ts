import { CatmullRomCurve3, Vector3 } from "three";
import type { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, IRON, LIT, SIDES, STEEL, TAU, turned, UP } from "../shopJoinery.ts";
import { LEVER } from "./leverPlan.ts";

const COPPER = 0xb06a42;
const BRIGHT_COPPER = 0xe0a076;
const BAKELITE = 0x2a211f;
const LACQUER = 0xc83f34;
const BARE_WOOD = 0xb5794f;
const TOUCHED_BRASS = blend(BRASS, 0xffe9b0, 0.55);
const WIRES = [0xa8433a, 0x2c3138] as const;
const APART = 0.04;
const BLADE = { width: 0.045, thick: 0.012 } as const;
const PIN = LEVER.out - 0.01;
const JAW_AT = 0.25;
const GRIP_LENGTH = 0.26;
const LACQUERED = [[0.024, 0.02], [0.031, 0.045], [0.0335, 0.07], [0.034, 0.09]] as const;
const HANDLED = [[0.034, 0.09], [0.0328, 0.11], [0.0324, 0.13], [0.0328, 0.15], [0.034, 0.17]] as const;
const FERRULE = [[0, 0], [0.019, 0], [0.027, 0.005], [0.027, 0.016], [0.023, 0.022]] as const;
const GLASS = { radius: 0.045, rows: 8 } as const;
const CAGE = { radius: 0.06, wire: 0.0028, rises: 0.078, arcs: 3 } as const;

export const OUTWARDS: Vec = [UP, 0, 0];
const ACROSS: Vec = [0, UP, 0];

function stadium(from: number, to: number, width: number, startsRound: boolean): [number, number][] {
  const r = width / 2;
  const bow = (middle: number, first: number) => Array.from({ length: 9 }, (_, i): [number, number] => [middle + Math.cos(first + (i / 8) * Math.PI) * r, Math.sin(first + (i / 8) * Math.PI) * r]);
  return [...bow(to - r, -UP), ...(startsRound ? bow(from + r, UP) : [[from, r], [from, -r]] as [number, number][])];
}

export function screw(a: Carver, at: Vec, color = STEEL, radius = 0.008): void {
  a.at(at, OUTWARDS, () => {
    turned(a, [[radius, 0], [radius, 0.002], [radius * 0.6, 0.005], [0, 0.006]], [0, 0, 0], color, 12);
    a.box([radius * 1.5, 0.0022, 0.001], [0, 0, 0.006], IRON, 0, { turn: [0, 0, a.random() * Math.PI] });
  });
}

export function wire(a: Carver, path: readonly Vec[], radius: number, color: number): void {
  const bends = new CatmullRomCurve3(path.map((spot) => new Vector3(...spot)));
  a.tube(bends.getPoints((path.length - 1) * 4).map(({ x, y, z }): Vec => [x, y, z]), radius, color, 7);
}

function nut(a: Carver, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    turned(a, [[0.015, 0], [0.015, 0.002], [0.01, 0.002]], [0, 0, 0], STEEL, 12);
    turned(a, [[0.0125, 0.002], [0.0125, 0.01], [0.0105, 0.012], [0, 0.012]], [0, 0, 0], BRASS, 6, { smooth: 30 });
    turned(a, [[0.006, 0.012], [0.006, 0.017], [0, 0.0185]], [0, 0, 0], TOUCHED_BRASS, 8);
  });
}

function hinge(a: Carver, out: number): void {
  for (const side of SIDES) {
    a.box([0.046, 0.016, 0.075], [side * (APART + 0.006), -0.008, LEVER.pivot], BRASS, 0.004);
    a.plate(stadium(0, out + 0.024, 0.048, false), 0.009, [side * (APART + 0.0155) + 0.0045, 0, LEVER.pivot], BRASS, 0.0015, { turn: [UP, 0, -UP] });
    nut(a, [side * (APART + 0.02), -out, LEVER.pivot], [0, side * UP, 0]);
    screw(a, [side * (APART + 0.006), -0.016, LEVER.pivot - 0.026], TOUCHED_BRASS, 0.006);
  }
  a.cylinder(0.008, APART * 2 + 0.04, [-APART - 0.02, -out, LEVER.pivot], STEEL, 0, 12, { turn: ACROSS });
}

function jaws(a: Carver, out: number, up: 1 | -1, metal: number): void {
  const deep = out + Math.sin(LEVER.up) * JAW_AT + 0.012;
  const z = LEVER.pivot + up * JAW_AT;
  for (const side of SIDES) {
    a.at([side * APART, 0, z], [0, 0, 0], () => {
      a.box([0.036, 0.022, 0.09], [0, -0.011, up * 0.018], metal, 0.004);
      nut(a, [0, -0.022, up * 0.044], OUTWARDS);
      for (const leaf of SIDES) {
        a.box([0.004, deep, 0.04], [leaf * 0.009, -deep / 2, 0], metal);
        a.box([0.004, 0.018, 0.04], [leaf * 0.0125, -deep - 0.007, 0], blend(metal, 0xffffff, 0.3), 0, { turn: [0, 0, leaf * 0.45] });
      }
    });
    if (up > 0) wire(a, [[side * APART, -0.036, z + 0.05], [side * APART, -0.036, z + 0.075], [side * 0.034, -0.02, z + 0.11], [side * 0.026, -0.006, LEVER.lamp - 0.06]], 0.0055, WIRES[side < 0 ? 0 : 1]);
  }
}

export function switchBase(a: Carver, face: number): void {
  const out = PIN - face;
  hinge(a, out);
  jaws(a, out, 1, STEEL);
  jaws(a, out, -1, COPPER);
}

export function switchHandle(a: Carver): void {
  const { length } = LEVER;
  for (const side of SIDES) {
    a.plate(stadium(-0.024, length - 0.03, BLADE.width, true), BLADE.thick, [side * APART + BLADE.thick / 2, 0, 0], COPPER, 0.0015, { turn: [0, -UP, 0] });
    a.plate(stadium(JAW_AT - 0.035, length - 0.03, BLADE.width + 0.0006, false), BLADE.thick + 0.0006, [side * APART + BLADE.thick / 2 + 0.0003, 0, 0], BRIGHT_COPPER, 0, { turn: [0, -UP, 0] });
    a.cylinder(0.009, 0.05, [side * APART, 0, length - 0.05], BRASS, 0, 12);
    nut(a, [side * APART, -0.017, length - 0.052], OUTWARDS);
  }
  a.box([0.125, 0.034, 0.03], [0, 0, length - 0.052], BAKELITE, 0.007);
  a.at([0, 0, length], ACROSS, () => {
    turned(a, HANDLED, [0, 0, -GRIP_LENGTH / 2], BARE_WOOD, 24);
    for (const end of [0, Math.PI]) {
      a.at([0, 0, 0], [end, 0, 0], () => {
        turned(a, LACQUERED, [0, 0, -GRIP_LENGTH / 2], LACQUER, 24);
        turned(a, FERRULE, [0, 0, -GRIP_LENGTH / 2], TOUCHED_BRASS, 24);
      });
    }
  });
}

export function pilotLamp(a: Carver, isLit: boolean): void {
  const dome = Array.from({ length: GLASS.rows + 1 }, (_, i): [number, number] => [Math.cos((i / GLASS.rows) * UP) * GLASS.radius, 0.026 + Math.sin((i / GLASS.rows) * UP) * GLASS.radius * 0.85]);
  a.at([0, 0, 0], OUTWARDS, () => {
    turned(a, [[0.074, 0], [0.074, 0.007], [0.07, 0.011], [0.058, 0.012]], [0, 0, 0], IRON, 28);
    turned(a, [[0.057, 0.01], [0.057, 0.022], [0.053, 0.029], [0.044, 0.03]], [0, 0, 0], BRASS, 28);
    turned(a, dome, [0, 0, 0], isLit ? 0x9dffb0 : 0x3f6b50, 24, isLit ? LIT : {});
    if (!isLit) a.ball(0.007, [-0.017, 0.017, 0.056], 0xb9d8c4, 2, { stretch: [1.4, 0.8, 0.4], turn: [0, 0, 0.8] });
    for (let i = 0; i < CAGE.arcs; i += 1) {
      const arc = Array.from({ length: 13 }, (_, k): Vec => [Math.cos((k / 12) * Math.PI) * CAGE.radius, 0, 0.01 + Math.sin((k / 12) * Math.PI) ** 0.75 * (CAGE.rises - 0.01)]);
      a.at([0, 0, 0], [0, 0, (i / CAGE.arcs) * Math.PI], () => a.tube(arc, CAGE.wire, STEEL, 6));
    }
    a.ring(CAGE.radius * 0.93, CAGE.wire, [0, 0, 0.046], STEEL, 24, 6);
    for (let i = 0; i < 3; i += 1) a.ball(0.0055, [Math.cos((i / 3) * TAU + 0.5) * 0.066, Math.sin((i / 3) * TAU + 0.5) * 0.066, 0.011], STEEL, 1, { stretch: [1, 1, 0.6] });
  });
}

export function cable(a: Carver, x: number, from: number, to: number): void {
  const y = -0.045;
  a.cylinder(0.034, 0.022, [x, y, from], BRASS, 0.004, 6);
  a.cylinder(0.028, 0.02, [x, y, from + 0.022], BRASS, 0.006, 16);
  a.tube(Array.from({ length: 9 }, (_, i): Vec => [x + Math.sin((i / 8) * Math.PI * 2) * 0.006, y, from + 0.03 + ((to - from - 0.03) * i) / 8]), 0.021, 0x24272c, 9);
  for (const z of [from + 0.2, from + 0.5]) {
    turned(a, [[0.022, -0.012], [0.0255, -0.012], [0.0255, 0.012], [0.022, 0.012]], [x, y, z], STEEL, 16, { smooth: 30 });
    for (const side of SIDES) {
      a.box([0.004, 0.044, 0.024], [x + side * 0.0235, y + 0.022, z], STEEL);
      a.box([0.034, 0.004, 0.024], [x + side * 0.0385, 0.001, z], STEEL, 0.001);
      screw(a, [x + side * 0.042, -0.001, z], BRASS, 0.007);
    }
  }
}

export function makersPlate(a: Carver, at: Vec): void {
  a.at(at, [0, 0, 0], () => {
    a.box([0.2, 0.004, 0.125], [0, -0.002, 0], BRASS, 0.0015);
    a.box([0.184, 0.003, 0.109], [0, -0.0042, 0], 0x2f2a24, 0.001);
    for (const [text, size, z] of [["MOLE AND SON", 0.0145, 0.032], ["SWITCHGEAR", 0.0115, 0.008], ["NO 0417", 0.02, -0.027]] as const) a.write(text, size, [0, -0.0064, z], TOUCHED_BRASS, [0, 0, 0], 0.0011);
    for (const x of SIDES) for (const z of SIDES) a.ball(0.0045, [x * 0.093, -0.005, z * 0.056], TOUCHED_BRASS, 1);
  });
}

export function numberTag(a: Carver, text: string, at: Vec): void {
  a.at(at, OUTWARDS, () => turned(a, [[0.024, 0], [0.024, 0.003], [0.022, 0.005], [0, 0.005]], [0, 0, 0], CREAM, 24));
  a.write(text, 0.026, [at[0], at[1] - 0.0062, at[2]], IRON, [0, 0, 0], 0.0019);
}
