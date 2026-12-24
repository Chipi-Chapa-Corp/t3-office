import type { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";
import { BRASS, CREAM, SIDES, STEEL, TAU, UP, WALNUT, WHITE } from "./shopJoinery.ts";

const THREAD = 0x33241f;
const STEAM_RED = 0xa8362f;
const IRONWORK = 0x24282c;

const globe = (radius: number, rows = 12): readonly (readonly [number, number])[] =>
  Array.from({ length: rows + 1 }, (_, i) => [i === 0 || i === rows ? 0 : radius * Math.sin((i / rows) * Math.PI), -radius * Math.cos((i / rows) * Math.PI)]);
const grownBy = (profile: readonly (readonly [number, number])[], size: number): readonly (readonly [number, number])[] => profile.map(([out, up]) => [out * size, up * size]);

const TORSO = [[0, 0], [0.22, 0.012], [0.38, 0.08], [0.475, 0.22], [0.495, 0.4], [0.45, 0.58], [0.36, 0.76], [0.27, 0.88], [0.2, 0.96]] as const;
const ARM = [[0, 0], [0.09, 0.012], [0.135, 0.07], [0.14, 0.17], [0.125, 0.3], [0.135, 0.42], [0.13, 0.52], [0.085, 0.585], [0, 0.6]] as const;
const LEG = [[0, 0], [0.12, 0.012], [0.18, 0.07], [0.19, 0.2], [0.165, 0.34], [0.16, 0.45], [0, 0.46]] as const;

export function bear(a: Carver, at: Vec, turn: number, size: number, fur: number, bow: number): void {
  const pale = blend(fur, WHITE, 0.46);
  const deep = blend(fur, 0x2b1a10, 0.34);
  const stitch = blend(fur, 0x2b1a10, 0.5);
  const s = size;
  const isClose = size > 0.3;
  const [round, limb, rows] = isClose ? [24, 18, 12] : [14, 10, 7];
  a.at(at, [0, 0, turn], () => a.good("plush", () => {
    a.lathe(grownBy(TORSO, s), [0, 0, 0], fur, round, { stretch: [1, 0.86, 1], smooth: 80, foot: deep });
    a.tube([[0, -0.335, 0.09], [0, -0.415, 0.22], [0, -0.432, 0.4], [0, -0.393, 0.58], [0, -0.315, 0.76]].map(([x, y, z]): Vec => [x! * s, y! * s, z! * s]), 0.008 * s, stitch, 5);
    if (isClose) for (let i = 0; i < 7; i += 1) a.box([0.052 * s, 0.012 * s, 0.01 * s], [0, (i < 1 || i > 5 ? -0.385 : -0.428) * s, (0.17 + i * 0.075) * s], stitch, 0, { turn: [0, i % 2 ? 0.35 : -0.35, 0] });
    a.at([0, -0.03 * s, 1.17 * s], [0.1, 0, 0.09], () => {
      a.lathe(grownBy(globe(0.36, rows), s), [0, 0, 0], fur, round, { stretch: [1.05, 0.95, 0.93], smooth: 80, foot: blend(fur, deep, 0.5) });
      a.lathe(grownBy(globe(0.185, rows - 2), s), [0, -0.29 * s, -0.075 * s], pale, round, { stretch: [1.08, 0.95, 0.82], smooth: 80 });
      a.lathe(grownBy(globe(0.062, rows - 3), s), [0, -0.462 * s, -0.015 * s], THREAD, limb, { stretch: [1.35, 0.62, 0.82], smooth: 80 });
      a.tube([[0, -0.474 * s, -0.06 * s], [0, -0.472 * s, -0.115 * s]], 0.0085 * s, THREAD, 5);
      for (const side of SIDES) {
        a.tube([[0, -0.472 * s, -0.115 * s], [side * 0.045 * s, -0.46 * s, -0.142 * s], [side * 0.085 * s, -0.436 * s, -0.12 * s]], 0.0085 * s, THREAD, 5);
        a.ball(0.043 * s, [side * 0.142 * s, -0.302 * s, 0.075 * s], 0x1c1410, isClose ? 2 : 1);
        a.ball(0.013 * s, [side * 0.142 * s - 0.012 * s, -0.338 * s, 0.092 * s], WHITE, 1, { glow: true });
        const isBent = side > 0;
        a.at([side * 0.262 * s, 0.02 * s, (isBent ? 0.262 : 0.275) * s], [UP + (isBent ? 0.75 : 0.1), side * 0.12, side * 0.38], () => {
          a.lathe([[0, -0.05], [0.085, -0.045], [0.132, -0.022], [0.14, 0.008], [0.125, 0.028], [0.098, 0.026]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0, 0], fur, limb, { smooth: 75, isOpen: true });
          a.lathe([[0.102, 0.024], [0.06, 0.004], [0, -0.004]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0, 0], pale, limb, { smooth: 80, isOpen: true });
        });
      }
      a.tube([[0, -0.335, 0.05], [0, -0.27, 0.21], [0, -0.11, 0.322], [0, 0.08, 0.33], [0, 0.26, 0.22]].map(([x, y, z]): Vec => [x! * s, y! * s, z! * s]), 0.006 * s, stitch, 4);
    });
    for (const side of SIDES) {
      a.at([side * 0.35 * s, -0.06 * s, 0.82 * s], [side < 0 ? 2.32 : 2.12, 0, side * 0.62], () => {
        a.lathe(grownBy(ARM, s), [0, 0, 0], fur, limb, { smooth: 80, foot: deep });
        a.lathe([[0.1, 0], [0.085, 0.012], [0, 0.018]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0.112 * s, 0.47 * s], pale, limb, { smooth: 70, turn: [-UP, 0, 0], stretch: [0.86, 1.05, 1] });
      });
      a.at([side * 0.24 * s, -0.16 * s, 0.165 * s], [1.5, 0, side * 0.36], () => {
        a.lathe(grownBy(LEG, s), [0, 0, 0], fur, round, { smooth: 80, foot: deep });
        a.lathe(grownBy(globe(0.19, rows - 2), s), [0, 0.05 * s, 0.47 * s], fur, round, { stretch: [0.86, 1.14, 0.55], smooth: 80 });
        a.lathe([[0.138, 0], [0.12, 0.014], [0, 0.02]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0.055 * s, 0.565 * s], pale, limb, { smooth: 70, stretch: [0.84, 1.15, 1] });
      });
    }
    a.at([0, -0.03 * s, 0.875 * s], [0.12, 0, 0], () => {
      a.ring(0.245 * s, 0.026 * s, [0, 0, 0], bow, round, 6);
      a.ball(0.045 * s, [0, -0.268 * s, 0], blend(bow, 0, 0.12), 2, { stretch: [1, 0.7, 1.1] });
      for (const side of SIDES) {
        a.lathe([[0.012, 0], [0.055, 0.05], [0.072, 0.11], [0.05, 0.155], [0.02, 0.165]].map(([out, up]) => [out! * s, up! * s] as const), [0, -0.27 * s, 0], bow, limb, { stretch: [1, 0.42, 1], turn: [0, side * 1.42, 0], smooth: 70 });
        a.skin([[side * 0.01, -0.285, -0.02], [side * 0.05, -0.33, -0.11], [side * 0.075, -0.375, -0.2]].map(([x, y, z]): Vec => [x! * s, y! * s, z! * s]), [[side * 0.05, -0.28, -0.01], [side * 0.115, -0.32, -0.1], [side * 0.15, -0.36, -0.18]].map(([x, y, z]): Vec => [x! * s, y! * s, z! * s]), [0, 0.2 * s, -0.1 * s], bow);
      }
    });
  }));
}

export function letterBlock(a: Carver, at: Vec, turn: number, size: number, color: number, letters: string): void {
  a.at(at, [0, 0, turn], () => a.good("block", () => {
    a.box([size, size, size], [0, 0, size / 2], 0xe2c391, size * 0.07);
    [0, UP, Math.PI, -UP].forEach((side, i) => a.at([0, 0, size / 2], [0, 0, side], () => {
      const rim = size * 0.36;
      for (const edge of SIDES) {
        a.box([rim * 2, size * 0.02, size * 0.05], [0, -size / 2, edge * rim], color);
        a.box([size * 0.05, size * 0.02, rim * 2], [edge * rim, -size / 2, 0], color);
      }
      if (i < 2) a.write(letters[i % letters.length]!, size * 0.46, [0, -size / 2 - 0.0005, 0], color, [0, 0, 0], size * 0.034);
    }));
  }));
}

export function beachBall(a: Carver, at: Vec, radius: number, colors: readonly number[]): void {
  a.at(at, [0, 0, 0], () => a.good("toy_ball", () => a.at([0, 0, 0], [0.5, 0.35, 0], () => {
    const [rows, gores] = [8, 24];
    const grid = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: gores + 1 }, (__, i): Vec => {
      const [high, round] = [(row / rows) * Math.PI, (i / gores) * TAU];
      return [Math.sin(high) * Math.cos(round) * radius, Math.sin(high) * Math.sin(round) * radius, -Math.cos(high) * radius];
    }));
    a.sheet(grid, [0, 0, 0], (_, column) => ({ color: colors[Math.floor(column / 4) % colors.length]! }), 80);
    for (const side of SIDES) a.cylinder(radius * 0.16, radius * 0.03, [0, 0, side > 0 ? radius * 0.975 : -radius * 1.005], CREAM, radius * 0.01, 14);
  })));
}

export function tinRobot(a: Carver, at: Vec, turn: number, size: number, color: number): void {
  const s = size;
  a.at(at, [0, 0, turn], () => a.good("robot", () => {
    const trim = blend(color, WHITE, 0.5);
    for (const side of SIDES) {
      a.box([0.17 * s, 0.27 * s, 0.09 * s], [side * 0.125 * s, -0.02 * s, 0.045 * s], IRONWORK, 0.02 * s);
      for (let i = 0; i < 3; i += 1) a.cylinder(0.062 * s, 0.03 * s, [side * 0.12 * s, 0, (0.09 + i * 0.045) * s], i % 2 ? STEEL : 0x8d969c, 0, 14);
      a.at([side * 0.255 * s, 0, 0.56 * s], [0, side * 0.3, 0], () => {
        a.ball(0.066 * s, [0, 0, 0], STEEL, 2);
        for (let i = 0; i < 4; i += 1) a.cylinder(0.042 * s, 0.03 * s, [0, 0, (-0.08 - i * 0.042) * s], i % 2 ? 0x8d969c : STEEL, 0, 12);
        for (const claw of SIDES) a.tube([[0, 0, -0.21 * s], [claw * 0.045 * s, 0, -0.245 * s], [claw * 0.02 * s, 0, -0.29 * s]], 0.014 * s, 0xc9473c, 6);
      });
    }
    a.box([0.44 * s, 0.3 * s, 0.4 * s], [0, 0, 0.42 * s], color, 0.035 * s);
    a.box([0.3 * s, 0.02 * s, 0.2 * s], [0, -0.152 * s, 0.46 * s], trim, 0.008 * s);
    for (const [i, dial] of [0xd9534a, 0xf0c04c, 0x5aa36a].entries()) a.cylinder(0.022 * s, 0.022 * s, [(i - 1) * 0.08 * s, -0.16 * s, 0.415 * s], dial, 0.005 * s, 12, { turn: [UP, 0, 0] });
    a.cylinder(0.062 * s, 0.014 * s, [-0.065 * s, -0.16 * s, 0.505 * s], CREAM, 0.004 * s, 18, { turn: [UP, 0, 0] });
    a.box([0.008 * s, 0.008 * s, 0.05 * s], [-0.052 * s, -0.177 * s, 0.525 * s], 0xc9473c, 0, { turn: [0, 0.6, 0] });
    for (let i = 0; i < 4; i += 1) a.box([0.09 * s, 0.01 * s, 0.01 * s], [0.075 * s, -0.163 * s, (0.475 + i * 0.022) * s], IRONWORK);
    for (const x of SIDES) for (const z of [0.25, 0.59]) a.ball(0.014 * s, [x * 0.185 * s, -0.15 * s, z * s], BRASS, 1);
    a.cylinder(0.09 * s, 0.05 * s, [0, 0, 0.62 * s], STEEL, 0.012 * s, 16);
    a.box([0.31 * s, 0.25 * s, 0.22 * s], [0, 0, 0.77 * s], STEEL, 0.03 * s);
    for (const side of SIDES) {
      a.cylinder(0.055 * s, 0.024 * s, [side * 0.078 * s, -0.124 * s, 0.795 * s], IRONWORK, 0.006 * s, 16, { turn: [UP, 0, 0] });
      a.cylinder(0.04 * s, 0.01 * s, [side * 0.078 * s, -0.146 * s, 0.795 * s], 0xffd676, 0.002 * s, 16, { turn: [UP, 0, 0], glow: true });
      a.cylinder(0.04 * s, 0.03 * s, [side * 0.155 * s, 0, 0.77 * s], color, 0.008 * s, 14, { turn: [0, side * UP, 0] });
    }
    for (let i = 0; i < 5; i += 1) a.box([0.012 * s, 0.012 * s, 0.045 * s], [(i - 2) * 0.034 * s, -0.128 * s, 0.7 * s], IRONWORK);
    a.tube([[0, 0, 0.88 * s], [0, 0, 0.98 * s]], 0.008 * s, IRONWORK, 6);
    a.ball(0.024 * s, [0, 0, 0.99 * s], 0xd9534a, 2);
    a.cylinder(0.012 * s, 0.07 * s, [0, 0.15 * s, 0.44 * s], BRASS, 0, 8, { turn: [-UP, 0, 0] });
    for (const side of SIDES) a.ring(0.036 * s, 0.011 * s, [side * 0.034 * s, 0.235 * s, 0.44 * s], BRASS, 12, 5, [UP, 0, 0]);
  }));
}

export function rocket(a: Carver, at: Vec, size: number): void {
  const s = size;
  a.at(at, [0, 0, 0.35], () => a.good("rocket", () => {
    a.lathe([[0.062, 0.1], [0.098, 0.16], [0.128, 0.3], [0.132, 0.46], [0.112, 0.66], [0.088, 0.78]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0, 0], 0xf0e8d6, 26, { smooth: 60 });
    a.lathe([[0.0885, 0.778], [0.06, 0.88], [0.028, 0.96], [0, 1]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0, 0], 0xcf4a40, 26, { smooth: 70 });
    for (const [z, out] of [[0.3, 0.13], [0.62, 0.119], [0.778, 0.09]] as const) a.ring(out * s, 0.007 * s, [0, 0, z * s], 0xcf4a40, 26, 5);
    a.lathe([[0.05, 0.1], [0.074, 0.02], [0.068, 0.018], [0.044, 0.09]].map(([out, up]) => [out! * s, up! * s] as const), [0, 0, 0], STEEL, 18, { smooth: 50, isOpen: true });
    for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU - UP], () => {
      a.at([0.098 * s, 0.011 * s, 0], [UP, 0, 0], () => a.plate([[0, 0.12], [0.022, 0.4], [0.075, 0.3], [0.125, 0.1], [0.135, 0], [0.105, 0], [0.07, 0.09]].map(([x, y]) => [x! * s, y! * s] as const), 0.022 * s, [0, 0, 0], 0xcf4a40, 0.006 * s));
    });
    a.cylinder(0.052 * s, 0.03 * s, [0, -0.108 * s, 0.53 * s], BRASS, 0.01 * s, 20, { turn: [UP, 0, 0] });
    a.cylinder(0.036 * s, 0.012 * s, [0, -0.131 * s, 0.53 * s], 0x8fc7d8, 0.004 * s, 18, { turn: [UP, 0, 0] });
    for (let i = 0; i < 6; i += 1) a.ball(0.006 * s, [Math.cos((i / 6) * TAU) * 0.044 * s, -0.139 * s, 0.53 * s + Math.sin((i / 6) * TAU) * 0.044 * s], 0x8a6a34, 1);
    a.write("7", 0.09 * s, [0, -0.13 * s, 0.38 * s], 0x35506a, [0, 0, 0], 0.007 * s);
  }));
}

export function brushTree(a: Carver, at: Vec, height: number, green: number): void {
  a.at(at, [0, 0, 0], () => a.good("toy_tree", () => {
    const h = height;
    a.cylinder(0.115 * h, 0.05 * h, [0, 0, 0], 0xb98a5a, 0.014 * h, 18);
    a.tube([[0, 0, 0.04 * h], [0, 0, 0.98 * h]], 0.014 * h, 0x7a8288, 5);
    const tiers = 8;
    const columns = 26;
    for (let tier = 0; tier < tiers; tier += 1) {
      const share = tier / tiers;
      const [out, z] = [h * 0.31 * (1 - share) ** 0.85 + 0.022 * h, h * (0.16 + share * 0.8)];
      const ring = (reach: number, up: number, isTips: boolean) => Array.from({ length: columns + 1 }, (_, i): Vec => {
        const turn = ((i % columns) / columns) * TAU + tier * 0.31;
        const long = isTips ? reach * (i % 2 ? 0.78 : 1) : reach;
        return [Math.cos(turn) * long, Math.sin(turn) * long, up - (isTips && i % 2 === 0 ? 0.026 * h : 0)];
      });
      a.sheet([ring(out * 0.72, z - 0.035 * h, false), ring(out, z - 0.012 * h, true), ring(0.012 * h, z + 0.12 * h, false)], [0, 0, z], (row, column) => ({ color: row ? blend(green, 0xffffff, column % 2 ? 0.05 : 0.16) : blend(green, 0x12241a, 0.5) }), 25);
    }
  }));
}

export function engine(a: Carver): void {
  a.box([0.27, 0.085, 0.016], [0, 0, 0.056], IRONWORK, 0.004);
  a.at([-0.03, 0, 0.115], [0, UP, 0], () => {
    a.cylinder(0.046, 0.165, [0, 0, 0], STEAM_RED, 0.004, 22);
    for (const z of [0.02, 0.075, 0.13]) a.ring(0.0465, 0.003, [0, 0, z], BRASS, 22, 5);
    a.cylinder(0.048, 0.024, [0, 0, 0.152], IRONWORK, 0.006, 22);
    a.cylinder(0.034, 0.005, [0, 0, 0.176], 0x3a4046, 0.002, 18);
    a.ball(0.006, [0, 0, 0.183], BRASS, 1);
  });
  a.lathe([[0.014, 0], [0.0135, 0.036], [0.022, 0.062], [0.024, 0.07], [0.018, 0.071], [0.013, 0.05]], [0.1, 0, 0.155], IRONWORK, 16, { smooth: 40 });
  a.lathe([[0.017, 0], [0.018, 0.01], [0.012, 0.024], [0, 0.03]], [0.045, 0, 0.157], BRASS, 16, { smooth: 60 });
  a.lathe([[0.009, 0], [0.009, 0.012], [0.014, 0.022], [0.006, 0.03], [0, 0.033]], [0.005, 0, 0.158], 0xe0bd72, 14, { smooth: 50 });
  for (const side of SIDES) {
    a.box([0.1, 0.007, 0.09], [-0.085, side * 0.046, 0.11], STEAM_RED, 0.002);
    for (const x of [-0.128, -0.042]) a.box([0.008, 0.008, 0.062], [x, side * 0.044, 0.18], STEAM_RED, 0.002);
    a.box([0.084, 0.004, 0.006], [-0.085, side * 0.05, 0.145], BRASS);
    a.write("7", 0.03, [-0.085, side * 0.0508, 0.112], BRASS, [0, 0, side < 0 ? 0 : Math.PI], 0.0026);
    for (const [x, r] of [[-0.09, 0.041], [-0.002, 0.041], [0.084, 0.026]] as const) {
      a.at([x, side * 0.055, r], [UP, 0, 0], () => {
        a.ring(r - 0.005, 0.0065, [0, 0, 0], IRONWORK, 18, 5);
        a.cylinder(0.009, 0.014, [0, 0, -0.007], BRASS, 0.003, 10);
        for (let i = 0; i < 4; i += 1) a.box([r * 1.76, 0.0055, 0.006], [0, 0, 0], STEAM_RED, 0, { turn: [0, 0, (i / 4) * Math.PI] });
      });
    }
    a.box([0.108, 0.005, 0.009], [-0.046, side * 0.0665, 0.034], 0xd5dade, 0.002);
    a.box([0.11, 0.005, 0.007], [0.052, side * 0.0665, 0.043], 0xd5dade, 0.002, { turn: [0, 0.11, 0] });
    a.cylinder(0.016, 0.052, [0.078, side * 0.06, 0.056], IRONWORK, 0.004, 14, { turn: [0, UP, 0] });
    a.cylinder(0.009, 0.012, [0.138, side * 0.028, 0.058], 0x8d969c, 0.003, 12, { turn: [0, UP, 0] });
  }
  a.lathe([[0.052, 0], [0.072, 0.002], [0.074, 0.009], [0.05, 0.02], [0, 0.026]], [-0.085, 0, 0.21], IRONWORK, 4, { stretch: [1.05, 0.98, 1], turn: [0, 0, Math.PI / 4] });
  a.cylinder(0.012, 0.012, [0.138, 0, 0.122], 0xffe3ac, 0.003, 12, { turn: [0, UP, 0], glow: true });
}

export function wagon(a: Carver, color: number, load: "coal" | "logs"): void {
  a.box([0.2, 0.085, 0.014], [0, 0, 0.052], IRONWORK, 0.004);
  a.box([0.19, 0.096, 0.01], [0, 0, 0.064], WALNUT, 0.003);
  for (const side of SIDES) {
    for (const [i, z] of [0.081, 0.104, 0.127].entries()) a.box([0.192, 0.007, 0.021], [0, side * 0.045, z], blend(color, 0, i === 1 ? 0.08 : 0), 0.0025);
    for (const z of [0.081, 0.104, 0.127]) a.box([0.007, 0.09, 0.021], [side * 0.0925, 0, z], color, 0.0025);
    for (const x of [-0.06, 0, 0.06]) a.box([0.008, 0.006, 0.072], [x, side * 0.051, 0.102], IRONWORK, 0.002);
    for (const x of [-0.062, 0.062]) a.at([x, side * 0.055, 0.026], [UP, 0, 0], () => {
      a.ring(0.021, 0.0058, [0, 0, 0], IRONWORK, 14, 4);
      a.cylinder(0.018, 0.006, [0, 0, -0.003], 0x8d969c, 0, 14);
      a.cylinder(0.006, 0.014, [0, 0, -0.007], BRASS, 0, 8);
    });
    a.tube([[side * 0.1, 0, 0.055], [side * 0.118, 0, 0.055], [side * 0.122, 0, 0.066]], 0.0035, 0x8d969c, 5);
  }
  if (load === "coal") for (let i = 0; i < 14; i += 1) a.ball(0.022 + a.random() * 0.01, [((i % 5) - 2) * 0.036, (Math.floor(i / 5) - 1) * 0.027, 0.126 + a.random() * 0.014], 0x1d1f22, 1, { rough: 0.35 });
  else for (const [y, z] of [[-0.027, 0.087], [0, 0.087], [0.027, 0.087], [-0.014, 0.111], [0.014, 0.111], [0, 0.134]] as const) {
    a.cylinder(0.0135, 0.172, [-0.086, y, z], 0x7a5638, 0, 9, { turn: [0, UP, 0] });
    for (const side of SIDES) a.cylinder(0.0108, 0.002, [side * 0.0865 - 0.001, y, z], 0xd9b98a, 0, 9, { turn: [0, UP, 0] });
  }
}
