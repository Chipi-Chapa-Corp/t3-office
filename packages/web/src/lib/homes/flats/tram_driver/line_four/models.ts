import { Carver } from "../../../../world/carver.ts";
import { blend, type Vec } from "../../../../world/sculptor.ts";
import { any, BRASS, CREAM, disc, IRON, LIT, OAK, PAINTED, SIDES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "../../../../world/shopJoinery.ts";
import type { Recipes } from "../../../../venues/venue.ts";
import { DESTINATIONS } from "../../../props/sizes.ts";
import { TRAM_DRIVER_PROPS } from "../../../props/tramDriver.ts";
import { BRIDGE, CAR, CAVITY, CITY_LIGHTS, PANEL, PLATFORM, RAIL, VIAL } from "./sizes.ts";

const GREEN = 0x2f5d46;
const MATCH = 0xdcb98a;
const HEAD = 0xb8392c;
const DUST = 0x7d7264;
const PLASTER = 0xc9bca4;
const PAPER = 0xd6c49a;
const INK = 0x2a2620;
const SUN = 0xffc163;
const NIGHT = 0x1b1f2b;
const HIGH = CAVITY.high - CAVITY.ground;

const recipe = (seed: number, reach: number, draw: (a: Carver) => void) => () => {
  const a = new Carver(seed, reach);
  draw(a);
  return a.standAs([]);
};

function matchTrack(a: Carver): void {
  for (const side of SIDES) a.box([RAIL.long, 0.07, 0.1], [0, side * 0.62, 0.17], STEEL, 0.015);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) {
    a.box([0.16, 2, 0.13], [x, 0, 0.065], blend(MATCH, WHITE, a.random() * 0.25), 0.02, { turn: [0, 0, (a.random() - 0.5) * 0.08] });
    if (a.random() < 0.6) a.ball(0.12, [x, (a.random() < 0.5 ? -1 : 1) * 1.04, 0.09], HEAD, 1, { stretch: [0.9, 1.5, 0.85] });
  }
}

function dustFloor(a: Carver): void {
  const wide = CAVITY.right - CAVITY.left;
  a.box([PANEL.long, wide + 1, 0.2], [0, -(CAVITY.left + CAVITY.right) / 2, -0.1], DUST, 0);
  for (let i = 0; i < 9; i += 1) {
    const [x, y] = [(a.random() - 0.5) * PANEL.long, -(CAVITY.left + 0.4 + a.random() * (wide - 0.8))];
    if (Math.abs(y) < 1.4) continue;
    a.ball(0.1 + a.random() * 0.24, [x, y, 0], blend(DUST, PLASTER, a.random()), 1, { stretch: [1.3, 1, 0.5], rough: 0.2 });
  }
}

function brickWall(a: Carver): void {
  const [long, high] = [3.9, 1.18];
  a.box([PANEL.long, 0.1, HIGH], [0, 0.42, HIGH / 2], blend(PLASTER, DUST, 0.4));
  for (let row = 0; row * high < HIGH; row += 1) {
    for (let i = 0; i < 2; i += 1) {
      const x = -PANEL.long / 2 + (i + 0.5) * (PANEL.long / 2);
      a.box([long, 0.5, high - 0.16], [x, 0.2 + a.random() * 0.12, (row + 0.5) * high], blend(WHITE, 0x9a8f88, a.random() * 0.5), 0.05, PAINTED);
    }
    if (a.random() < 0.6) a.ball(0.18, [(a.random() - 0.5) * 7, -0.02, row * high + 0.03], PLASTER, 1, { stretch: [2.4, 0.8, 0.7], rough: 0.2 });
  }
}

function boardWall(a: Carver): void {
  for (let i = 0; i < 5; i += 1) {
    const x = -PANEL.long / 2 + (i + 0.5) * (PANEL.long / 5);
    a.box([PANEL.long / 5 - 0.06, 0.24, HIGH], [x, 0.2, HIGH / 2], blend(WALNUT, OAK, 0.15 + a.random() * 0.4), 0.03);
    for (const z of [1.2, 6.4, 10.4]) a.cylinder(0.09, 0.05, [x + (a.random() - 0.5) * 0.7, 0.08, z], IRON, 0, 6, { turn: [UP, 0, 0] });
  }
}

function paperWall(a: Carver, hole: boolean): void {
  const inHole = (x: number, z: number) => hole && Math.abs(x) < 2.3 && z > 2.2 && z < 7.2;
  if (!hole) a.box([PANEL.long, 0.06, HIGH], [0, 0.5, HIGH / 2], PAPER);
  else {
    a.box([PANEL.long, 0.06, 2.2], [0, 0.5, 1.1], PAPER);
    a.box([PANEL.long, 0.06, HIGH - 7.2], [0, 0.5, (HIGH + 7.2) / 2], PAPER);
    for (const side of SIDES) a.box([PANEL.long / 2 - 2.3, 0.06, 5], [side * (PANEL.long / 4 + 1.15), 0.5, 4.7], PAPER);
    a.box([PANEL.long + 6, 0.06, HIGH - 1], [0, 3.4, HIGH / 2], blend(SUN, 0xb07a3a, 0.45), 0, LIT);
    turned(a, [[2.5, 0], [2.42, 0.1], [1.2, 1.15], [0.35, 1.5], [0.3, 1.9], [0, 1.95]], [0.4, 2.9, 5.5], GREEN, 32, ROUND);
    a.ball(1.05, [0.4, 2.9, 5.35], 0xfff0c4, 3, LIT);
    a.tube([[0.4, 2.9, 7.4], [0.4, 2.9, HIGH - 0.4]], 0.05, INK, 6);
    for (let i = 0; i < 14; i += 1) {
      const turn = (i / 14) * TAU;
      const [x, z] = [Math.cos(turn) * 2.35, 4.7 + Math.sin(turn) * 2.55];
      a.box([0.7 + a.random() * 0.5, 0.05, 0.6 + a.random() * 0.5], [x, 0.4 - a.random() * 0.3, z], blend(PAPER, WHITE, 0.3), 0, { turn: [0.5 * Math.sin(turn), turn, 0.4 * Math.cos(turn)] });
    }
  }
  for (let i = 0; i < 4; i += 1) for (let k = 0; k < 4; k += 1) {
    const [x, z] = [-3 + i * 2 + (k % 2) * 0.9, 1.3 + k * 2.9];
    if (Math.abs(x) < 3.6 && !inHole(x, z)) for (let petal = 0; petal < 5; petal += 1) a.ball(0.2, [x + Math.cos((petal / 5) * TAU) * 0.28, 0.46, z + Math.sin((petal / 5) * TAU) * 0.28], blend(PAPER, 0xa0704a, 0.35), 1, { stretch: [1, 0.12, 1] });
  }
  for (let row = 0; row < 9; row += 1) {
    const z = 0.7 + row * 1.32;
    const pieces = hole && z > 1.8 && z < 7.6 ? ([[-3.2, 1.6], [3.2, 1.6]] as const) : ([[0, PANEL.long]] as const);
    for (const [x, long] of pieces) a.box([long, 0.16, 0.34], [x, 0.2, z], blend(OAK, WALNUT, a.random() * 0.5), 0.02, { turn: [0, (a.random() - 0.5) * 0.02, 0] });
  }
  a.box([0.5, 0.4, HIGH], [-PANEL.long / 2 + 0.3, 0, HIGH / 2], OAK, 0.03);
}

function pipeWall(a: Carver): void {
  a.box([PANEL.long, 0.1, HIGH], [0, 0.6, HIGH / 2], 0x5a5f63);
  for (const [z, r, color] of [[2.2, 0.75, 0xa85f3c], [4.6, 0.5, 0x6f8c86], [7.6, 1, 0x8a8f94]] as const) {
    a.cylinder(r, PANEL.long, [-PANEL.long / 2, -0.1, z], color, 0, 16, { turn: [0, UP, 0] });
    a.cylinder(r + 0.16, 0.3, [-2.4, -0.1, z], blend(color, WHITE, 0.2), 0.04, 16, { turn: [0, UP, 0] });
    for (const turn of [2.6, 3.4, 4.2]) a.ball(0.07, [-2.42, -0.1 + Math.cos(turn) * (r + 0.09), z + Math.sin(turn) * (r + 0.09)], IRON, 1);
  }
}

function tileWall(a: Carver): void {
  a.box([PANEL.long, 0.1, HIGH], [0, 0.3, HIGH / 2], 0x51605a);
  for (let row = 0; row < 6; row += 1) for (let i = 0; i < 8; i += 1) a.box([0.95, 0.1, 0.72], [-3.5 + i, 0.2, 0.55 + row * 0.78], row === 5 ? GREEN : blend(CREAM, 0xb8c4b8, a.random() * 0.6), 0.03);
}

function joist(a: Carver): void {
  const wide = CAVITY.right - CAVITY.left;
  a.box([0.9, wide, 1.6], [0, -(CAVITY.left + CAVITY.right) / 2, 0.8], blend(WALNUT, OAK, 0.3), 0.05);
  a.tube([[0, -2, 0], [0.3, -1.4, -1.1], [0.1, 0.4, -1.5], [-0.2, 1.7, 0]], 0.012, 0xcfd3d6, 3);
}

function levelBridge(a: Carver): void {
  const long = BRIDGE.to - BRIDGE.from;
  a.box([long, 2.6, 0.5], [0, 0, -0.26], 0xe2b33a, 0.05);
  a.box([long, 2.2, 1.6], [0, 0, -1.3], 0xc99a2c, 0.05);
  for (const x of SIDES) a.box([0.6, 2.8, 2.6], [x * (long / 2 - 0.3), 0, -1.1], IRON, 0.05);
  for (const side of SIDES) {
    for (const [x, wide] of [[-9.4, 9], [9.4, 9]] as const) a.box([wide, 0.14, 0.5], [x, side * 1.32, 0.2], 0xe2b33a, 0.03);
    for (let i = -13; i <= 13; i += 1) a.box([0.05, 0.02, i % 5 ? 0.25 : 0.5], [i, side * 1.31, -0.3], INK);
  }
  for (const x of SIDES) a.box([0.3, 0.7, 1.2], [x * (VIAL.long / 2 + 0.15), 1.75, VIAL.up], IRON, 0.04);
  a.cylinder(0.42, VIAL.long, [-VIAL.long / 2, 1.75, VIAL.up], 0xa8e05a, 0, 14, { turn: [0, UP, 0], glow: true });
}

function cityBlock(a: Carver, light: number): void {
  for (let row = 0; row < 7; row += 1) for (let i = 0; i < 3; i += 1) if (a.random() > 0.12) a.quad(1.1, 1, [-1.5 + i * 1.5, 0.2, 6 + row * 1.6], light, LIT);
  a.box([5, 0.3, 13], [0, 0.4, 11], NIGHT, 0.05);
  a.box([5.4, 0.7, 0.3], [0, 0.4, 17.6], NIGHT, 0.05);
  a.cylinder(0.7, 1.3, [1.2, 0.4, 18.6], NIGHT, 0.05, 10);
  a.cylinder(0.05, 2.6, [-1.6, 0.4, 17.7], NIGHT, 0, 5);
}

const signalLamp = (color: number) => (a: Carver): void => a.ball(0.19, [0, 0, 0], color, 2, { ...LIT, stretch: [1, 0.5, 1] });

const globe = (radius: number, rows: number) => Array.from({ length: rows + 1 }, (_, i) => [Math.sin((i / rows) * Math.PI) * radius, -Math.cos((i / rows) * Math.PI) * radius] as const);
const GLOBE = globe(0.18, 8);
const BULB = globe(0.055, 7);

function tramTail(a: Carver): void {
  const bow = (out: number, z: number) => Array.from({ length: 13 }, (_, i): Vec => {
    const turn = (i / 6 - 1) * UP;
    return [-CAR.half - Math.cos(turn) * (0.46 + out), Math.sin(turn) * (CAR.side + 0.05 + out), z];
  });
  const middle: Vec = [-CAR.half + 1, 0, 0.4];
  for (const [low, high, color] of [[-0.12, 0.62, GREEN], [0.68, 0.88, CREAM]] as const) {
    a.sheet([bow(0, low), bow(0, high)], middle, () => ({ color }), 60);
    a.sheet([bow(-0.06, low), bow(-0.06, high)], [-9, 0, 0.4], () => ({ color }), 60);
  }
  a.sheet([bow(-0.03, 0), bow(-0.03, 0).map(([, y]): Vec => [-CAR.half, y, 0])], [-CAR.half, 0, -9], () => ({ color: WALNUT }));
  a.tube(bow(0.005, 0.65), 0.035, BRASS, 6);
  a.tube(bow(-0.03, CAR.sill), 0.055, WALNUT, 8);
  a.tube(bow(0.03, -0.12), 0.05, IRON, 6);
  for (const y of SIDES) {
    a.at([-CAR.half - 0.33, y * 0.86, 0.5], [0, 0, y * -0.72], () => {
      a.cylinder(0.12, 0.06, [-0.07, 0, 0], BRASS, 0.015, 16, { turn: [0, UP, 0] });
      a.ball(0.085, [-0.09, 0, 0], 0xff3b2a, 2, { ...LIT, stretch: [0.6, 1, 1] });
    });
    a.box([0.3, 0.34, 0.05], [-CAR.half - 0.2, y * 0.98, -0.34], WALNUT, 0.015);
    a.tube([[-CAR.half - 0.2, y * 1.1, -0.34], [-CAR.half - 0.2, y * 1.16, -0.1]], 0.02, IRON, 6);
  }
  a.cylinder(0.07, 0.22, [-CAR.half - 0.42, 0, -0.24], IRON, 0.02, 12, { turn: [0, -UP, 0] });
  a.cylinder(0.16, 0.05, [-CAR.half - 0.64, 0, -0.24], STEEL, 0.02, 16, { turn: [0, -UP, 0] });
  a.write("4", 0.42, [-CAR.half - 0.475, 0, 0.32], 0xe8c878, [0, 0, -UP], 0.03);
}

function hoop(a: Carver): void {
  const arch = Array.from({ length: 11 }, (_, i) => [-Math.cos((i / 10) * Math.PI) * CAR.side, 1.75 + Math.sin((i / 10) * Math.PI) * 0.67] as const);
  a.tube([[0, -CAR.side, 0], ...arch.map(([y, z]): Vec => [0, y, z]), [0, CAR.side, 0]], 0.03, BRASS, 8);
  for (const [y, z] of [arch[3]!, arch[5]!, arch[7]!]) {
    turned(a, [[0.018, 0.06], [0.03, 0.04], [0.026, 0]], [0, y, z - 0.08], IRON, 8);
    turned(a, BULB, [0, y, z - 0.12], 0xffe0a0, 14, LIT);
  }
}

function summerCar(a: Carver): void {
  const long = CAR.half * 2;
  const wide = CAR.side * 2;
  a.box([long, wide + 0.1, 0.12], [0, 0, -0.06], WALNUT, 0.02);
  for (let i = -5; i <= 5; i += 1) a.box([long - 0.2, 0.012, 0.01], [0, i * 0.21, 0.003], INK);
  a.box([long, wide - 0.5, 0.26], [0, 0, -0.26], IRON, 0.04);
  for (const x of SIDES) for (const y of SIDES) a.cylinder(0.27, 0.12, [x * 2.1, y * 0.62 + 0.06, -0.32], IRON, 0.02, 16, { turn: [UP, 0, 0] });
  const side = (x: number, y: number, length: number) => {
    a.box([length, 0.07, 0.62], [x, y, 0.31], GREEN, 0.015);
    a.box([length, 0.09, 0.06], [x, y, 0.65], BRASS, 0.01);
    a.box([length, 0.07, 0.2], [x, y, 0.78], CREAM, 0.01);
    a.box([length, 0.12, 0.05], [x, y, CAR.sill], WALNUT, 0.015);
  };
  const beside = CAR.half - CAR.door;
  side(0, CAR.side + 0.03, long);
  for (const x of SIDES) side(x * (CAR.door + beside / 2), -CAR.side - 0.03, beside);
  tramTail(a);
  for (const y of SIDES) a.tube([[-3.7, y * 0.72, 2.3], [2.25, y * 0.72, 2.3]], 0.016, BRASS, 6);
  for (const y of SIDES) a.write("4", 0.5, [-1.7, y * (CAR.side + 0.07), 0.32], 0xe8c878, [0, 0, y > 0 ? Math.PI : 0], 0.02);
}

const [WIDE, DEEP] = [PLATFORM.half * 2, PLATFORM.back - PLATFORM.edge];

function stopPole(a: Carver): void {
  turned(a, [[0.2, 0], [0.2, 0.08], [0.05, 0.14], [0.045, 2.7], [0.09, 2.76], [0, 2.86]], [0, 0, 0], IRON, 12);
  for (const z of [2.08, 2.42]) a.cylinder(0.07, 0.05, [0, 0, z], BRASS, 0.01, 12);
  turned(a, GLOBE, [0, 0, 2.98], 0xffe0a0, 18, LIT);
}

function nameBoard(a: Carver, name: string): void {
  a.box([1.9, 0.04, 0.56], [0, -0.06, 2.25], CREAM, 0.015);
  a.write(name, 0.3, [0, -0.08, 2.25], GREEN, [0, 0, 0], 0.02);
}

function tag(a: Carver, lost: string, wants: string): void {
  a.box([1.24, 0.03, 0.56], [0, 0, 0], 0xe9dcc0, 0.03);
  a.tube([[-0.56, 0, 0.18], [-0.72, 0, 0.36], [-0.5, 0, 0.5]], 0.012, 0xb0322c, 5);
  a.write(`${lost}?`, 0.16, [0.03, -0.02, 0.12], INK, [0, 0, 0], 0.012);
  a.write(`TO ${wants}`, 0.13, [0.03, -0.02, -0.13], 0xb0322c, [0, 0, 0], 0.01);
}

const BOXWOOD = 0xeed9b0;
const GRAIN = 0xcfae7c;
const ROUND = { smooth: 60 } as const;

function face(a: Carver, y: number, z: number, size: number, brow: number): void {
  for (const side of SIDES) {
    a.ball(size * 0.17, [side * size * 0.38, y, z], WHITE, 2, { stretch: [1, 0.35, 1.15] });
    a.ball(size * 0.1, [side * size * 0.37, y - size * 0.045, z], INK, 1, { stretch: [1, 0.4, 1.1] });
    a.quad(size * 0.05, size * 0.05, [side * size * 0.37 + size * 0.03, y - size * 0.09, z + size * 0.045], WHITE);
    a.ball(size * 0.13, [side * size * 0.62, y + size * 0.1, z - size * 0.24], 0xe39a84, 1, { stretch: [1.1, 0.3, 0.75] });
    a.tube([[side * size * 0.2, y - size * 0.02, z + size * 0.27], [side * size * 0.4, y - size * 0.03, z + size * 0.33], [side * size * 0.56, y + size * 0.04, z + size * 0.27]], size * 0.028, brow, 5);
  }
}

function pawn(a: Carver): void {
  disc(a, 0.35, 0.03, [0, 0, 0], GREEN, 28);
  turned(a, [[0.34, 0.03], [0.375, 0.05], [0.375, 0.12], [0.34, 0.15], [0.335, 0.17], [0.35, 0.19], [0.33, 0.24], [0.24, 0.31], [0.18, 0.44], [0.145, 0.64], [0.14, 0.84], [0.155, 0.9], [0.24, 0.93], [0.265, 0.955], [0.24, 0.985], [0.16, 1], [0.14, 1.03]], [0, 0, 0], BOXWOOD, 24, ROUND);
  for (const [r, z] of [[0.372, 0.085], [0.262, 0.955]] as const) a.ring(r, 0.007, [0, 0, z], GRAIN, 28, 4);
  for (let i = 0; i < 7; i += 1) {
    const turn = i * 0.9 + 0.4;
    a.tube([[0.33, 0.24], [0.183, 0.44], [0.148, 0.66], [0.143, 0.84]].map(([r, z]): Vec => [Math.cos(turn + z! * 0.3) * r!, Math.sin(turn + z! * 0.3) * r!, z!]), 0.005, GRAIN, 3);
  }
  a.lathe(Array.from({ length: 13 }, (_, i): readonly [number, number] => [Math.sin((i / 12) * Math.PI) * 0.255, 1.23 - Math.cos((i / 12) * Math.PI) * 0.255]), [0, 0, 0], BOXWOOD, 24, ROUND);
  a.ring(0.246, 0.006, [0, 0, 1.3], GRAIN, 28, 4);
  face(a, -0.238, 1.23, 0.27, 0x8a6238);
  a.tube([[-0.05, -0.247, 1.12], [-0.02, -0.249, 1.106], [0.025, -0.249, 1.106], [0.055, -0.246, 1.124]], 0.008, 0x7a3b2e, 5);
  a.box([0.09, 0.05, 0.05], [0.31, -0.17, 0.12], 0xf7e7c6, 0.012, { turn: [0.3, 0.2, 0.6] });
}

function seamstress(a: Carver): void {
  turned(a, [[0.36, 0], [0.395, 0.02], [0.4, 0.05], [0.385, 0.2], [0.33, 0.42], [0.235, 0.6], [0.2, 0.68], [0.215, 0.74], [0.17, 0.82], [0.09, 0.86]], [0, 0, 0], 0x6d5080, 22, ROUND);
  for (let i = 0; i < 16; i += 1) a.ball(0.03, [Math.cos((i / 16) * TAU) * 0.392, Math.sin((i / 16) * TAU) * 0.392, 0.03], CREAM, 1, { stretch: [1, 1, 0.8] });
  a.sheet([0.42, 0.3, 0.16, 0.09].map((z, row) => Array.from({ length: 7 }, (_, i): Vec => {
    const turn = -UP + ((i - 3) / 3) * 0.62;
    const reach = [0.345, 0.378, 0.402, 0.41][row]!;
    return [Math.cos(turn) * reach, Math.sin(turn) * reach, z];
  })), [0, 0, 0.3], () => ({ color: CREAM }), 60);
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [Math.cos((i / 12) * TAU) * 0.214, Math.sin((i / 12) * TAU) * 0.214, 0.66]), 0.02, CREAM, 6);
  for (const [i, color] of [0xd4544a, 0xf0c04c, 0x3f86b8].entries()) {
    a.cylinder(0.03, 0.07, [-0.12 + i * 0.12, -0.41, 0.2], color, 0.004, 12);
    for (const z of [0.195, 0.268]) a.cylinder(0.038, 0.01, [-0.12 + i * 0.12, -0.41, z], OAK, 0.002, 12);
  }
  a.tube([[-0.24, 0, 0.74], [-0.36, -0.08, 0.56], [-0.2, -0.3, 0.5]], 0.045, 0x6d5080, 8);
  a.tube([[0.24, 0, 0.74], [0.37, -0.06, 0.58], [0.34, -0.2, 0.52]], 0.045, 0x6d5080, 8);
  for (const at of [[-0.18, -0.32, 0.5], [0.34, -0.23, 0.52]] as const) a.ball(0.045, at, 0xf0c8a4, 1);
  a.lathe(Array.from({ length: 9 }, (_, i): readonly [number, number] => [Math.sin((i / 8) * Math.PI) * 0.225, 0.985 - Math.cos((i / 8) * Math.PI) * 0.225]), [0, 0, 0], 0xf0c8a4, 22, ROUND);
  a.ball(0.03, [0, -0.232, 0.96], 0xe6b48e, 1);
  for (const side of SIDES) for (let i = 0; i < 4; i += 1) a.ball(0.055, [side * (0.19 + i * 0.008), -0.075 + i * 0.05, 1.03 - i * 0.045], 0xd8d6d2, 1);
  face(a, -0.206, 1, 0.24, 0xb8b4ae);
  a.tube([[-0.045, -0.214, 0.9], [0, -0.219, 0.885], [0.045, -0.214, 0.9]], 0.008, 0xb0322c, 5);
  a.at([0.02, 0.01, 1.085], [0.06, -0.08, 0], () => {
    turned(a, [[0.262, 0], [0.272, 0.012], [0.262, 0.035], [0.248, 0.045], [0.215, 0.28], [0.19, 0.35], [0.12, 0.392], [0, 0.4]], [0, 0, 0], STEEL, 22, ROUND);
    a.ring(0.252, 0.008, [0, 0, 0.055], BRASS, 22, 4);
    for (let row = 0; row < 4; row += 1) for (let i = 0; i < 12; i += 1) {
      const turn = ((i + (row % 2) / 2) / 12) * TAU;
      const r = 0.241 - row * 0.0065;
      a.at([0, 0, 0.1 + row * 0.055], [0, 0, turn], () => turned(a, [[0.015, 0], [0.009, 0.006], [0, 0.007]], [r - 0.003, 0, 0], 0x7d838a, 7, { turn: [0, UP, 0] }));
    }
  });
}

function tinMouse(a: Carver): void {
  const [TIN, SEAM] = [0x8fa9b8, 0x5e7482];
  const rings = [[-0.5, 0.05, 0.33], [-0.42, 0.13, 0.335], [-0.3, 0.215, 0.36], [-0.12, 0.29, 0.385], [0.12, 0.325, 0.4], [0.34, 0.3, 0.385], [0.52, 0.21, 0.345], [0.6, 0.08, 0.32], [0.62, 0, 0.32]] as const;
  a.sheet(rings.map(([y, r, z]) => Array.from({ length: 17 }, (_, i): Vec => {
    const turn = (i / 16) * TAU;
    return [Math.cos(turn) * r, y, Math.max(0.09, z + Math.sin(turn) * r * 1.02)];
  })), [0, 0.1, 0.36], (row, column) => ({ color: column >= 9 && column < 15 && row > 1 && row < 7 ? 0xe9dcc0 : TIN }), 60);
  for (const side of SIDES) {
    a.tube(rings.slice(0, 8).map(([y, r, z]): Vec => [side * r, y, z]), 0.009, SEAM, 4);
    a.at([side * 0.19, -0.2, 0.63], [0.15, side * 0.28, side * 0.35], () => {
      a.cylinder(0.165, 0.022, [0, 0, 0], TIN, 0.008, 18, { turn: [UP, 0, 0] });
      a.cylinder(0.115, 0.012, [0, -0.022, 0], 0xe8a7a0, 0.004, 18, { turn: [UP, 0, 0] });
      a.ring(0.16, 0.011, [0, -0.012, 0], SEAM, 18, 4, [UP, 0, 0]);
    });
    a.cylinder(0.11, 0.05, [side * 0.27 - 0.025, 0.3, 0.11], 0xb0322c, 0.012, 20, { turn: [0, UP, 0] });
    a.cylinder(0.035, 0.07, [side * 0.27 - 0.035, 0.3, 0.11], BRASS, 0.004, 10, { turn: [0, UP, 0] });
    for (const rise of [-0.03, 0.02, 0.07]) a.tube([[side * 0.05, -0.46, 0.33], [side * 0.2, -0.53, 0.33 + rise], [side * 0.34, -0.5, 0.33 + rise * 1.9]], 0.0045, INK, 3);
  }
  a.ball(0.052, [0, -0.51, 0.345], 0x2b2320, 2);
  face(a, -0.375, 0.47, 0.31, SEAM);
  a.tube([[0, 0.6, 0.3], [0.09, 0.78, 0.17], [0.02, 0.95, 0.14], [-0.1, 1.08, 0.2], [-0.05, 1.2, 0.33], [0.06, 1.22, 0.4]], 0.02, 0xe8a7a0, 7);
  a.cylinder(0.062, 0.03, [0, 0.2, 0.72], BRASS, 0.008, 18);
  a.write("4", 0.13, [0, 0.605, 0.42], 0xb0322c, [0, 0, Math.PI], 0.006);
}

function crown(a: Carver): void {
  a.sheet([[0, 1], [0.05, 1.02], [0.09, 1.04]].map(([z, r]) => Array.from({ length: 23 }, (_, i): Vec => [Math.cos((i / 22) * TAU) * 0.18 * r!, Math.sin((i / 22) * TAU) * 0.18 * r!, z!])), [0, 0, 0.04], () => ({ color: BRASS }), 60);
  a.sheet([[0.09, 0.97], [0, 0.93]].map(([z, r]) => Array.from({ length: 23 }, (_, i): Vec => [Math.cos((i / 22) * TAU) * 0.18 * r!, Math.sin((i / 22) * TAU) * 0.18 * r!, z!])), [0, 0, 9], () => ({ color: 0x9a7434 }), 60);
  for (const [z, thick] of [[0, 0.012], [0.09, 0.009]] as const) a.ring(0.183, thick, [0, 0, z], 0xe0bb68, 22, 5);
  a.ball(0.15, [0, 0, 0.09], 0x9a2a3a, 2, { stretch: [1, 1, 0.72] });
  for (let i = 0; i < 6; i += 1) {
    const turn = (i / 6) * TAU;
    const spot = (r: number, z: number): Vec => [Math.cos(turn) * r, Math.sin(turn) * r, z];
    a.tube([spot(0.186, 0.09), spot(0.212, 0.17), spot(0.196, 0.235)], 0.017, BRASS, 6);
    a.ball(0.03, spot(0.196, 0.25), 0xfff0d8, 1);
    a.ball(0.021, [Math.cos(turn + TAU / 12) * 0.188, Math.sin(turn + TAU / 12) * 0.188, 0.046], i % 2 ? 0x3f86b8 : 0xd4443f, 1);
  }
  a.ball(0.034, [0, 0, 0.225], BRASS, 1);
}

function button(a: Carver, radius: number, at: Vec, turn: Vec, color: number): void {
  a.at(at, turn, () => {
    turned(a, [[radius * 0.9, 0], [radius, 0.03], [radius * 0.95, 0.08], [radius * 0.72, 0.075], [radius * 0.66, 0.05], [0, 0.05]], [0, 0, 0], color, 18);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(radius * 0.09, 0.012, [x * radius * 0.2, y * radius * 0.2, 0.045], INK, 0, 6);
  });
}

function die(a: Carver, size: number, at: Vec, turn: Vec): void {
  a.at(at, turn, () => {
    a.box([size, size, size], [0, 0, 0], 0xf4ecd8, size * 0.12);
    for (const [x, y] of [[-1, -1], [0, 0], [1, 1]] as const) a.ball(size * 0.08, [x * size * 0.24, y * size * 0.24, size / 2], INK, 1, { stretch: [1, 1, 0.3] });
    for (const x of SIDES) for (const z of [-1, 0, 1]) a.ball(size * 0.08, [x * size * 0.22, -size / 2, z * size * 0.26], INK, 1, { stretch: [1, 0.3, 1] });
  });
}

function coin(a: Carver, radius: number, at: Vec, turn: Vec, color: number): void {
  a.at(at, turn, () => {
    turned(a, [[radius, 0], [radius, 0.05], [radius * 0.88, 0.05], [radius * 0.86, 0.035], [0, 0.035]], [0, 0, 0], color, 24);
    a.write("5", radius * 0.95, [0.02, 0, 0.036], blend(color, INK, 0.35), [-UP, 0, 0], 0.012);
  });
}

function heap(a: Carver): void {
  coin(a, 0.62, [-0.55, -0.3, 0.11], [0.06, 0.04, 1.9], 0xc08a4a);
  coin(a, 0.7, [0.35, 0.55, 0.55], [1.15, 0.2, 0.3], STEEL);
  button(a, 0.5, [0.55, -0.55, 0.05], [0.1, 0, 0.7], 0xd4544a);
  button(a, 0.38, [-0.15, -0.72, 0.05], [0, 0, 0.2], 0x3f86b8);
  button(a, 0.44, [0.95, 0.1, 0.28], [0.5, 0.6, 0], 0xf0c04c);
  button(a, 0.34, [-1.2, 0.35, 0.05], [0, 0.05, 1], 0x5aa36a);
  die(a, 0.5, [0.15, 0.05, 0.3], [0.1, 0.05, 0.5]);
  die(a, 0.42, [-0.35, 0.35, 0.62], [0.5, 0.3, 0.2]);
  for (const [at, r, color] of [[[1.25, -0.5, 0.26], 0.26, 0x3f7fc4], [[0.45, -0.05, 0.78], 0.24, 0x4fae7a]] as const) {
    a.ball(r, at, color, 2);
    a.tube(Array.from({ length: 7 }, (_, i): Vec => [at[0] + Math.cos(i * 0.9) * r * 0.97, at[1] - Math.sin(i * 0.5) * r * 0.45, at[2] + Math.sin(i * 0.9) * r * 0.86]), r * 0.09, blend(color, WHITE, 0.6), 5);
  }
  a.tube([[-1.5, -0.85, 0.06], [-0.3, -1.05, 0.06], [0.2, -1.05, 0.08], [0.32, -0.96, 0.1], [0.2, -0.88, 0.1], [-0.5, -0.86, 0.08], [-0.75, -0.8, 0.09], [-1, -0.86, 0.08], [-1.42, -0.72, 0.07]], 0.03, INK, 6);
}

const OWN = {
  match_track: recipe(9600, 0.3, matchTrack),
  dust_floor: recipe(9601, 0.6, dustFloor),
  wall_bricks: recipe(9602, 0.8, brickWall),
  wall_boards: recipe(9603, 0.6, boardWall),
  wall_paper: recipe(9604, 0.6, (a) => paperWall(a, false)),
  wall_torn: recipe(9605, 0.6, (a) => paperWall(a, true)),
  wall_pipes: recipe(9606, 0.8, pipeWall),
  wall_tiles: recipe(9607, 0.4, tileWall),
  joist: recipe(9608, 0.6, joist),
  level_bridge: recipe(9609, 0.6, levelBridge),
  level_bubble: recipe(9610, 0, (a) => a.ball(0.36, [0, 0, 0], 0xf0ffd8, 2, { ...LIT, stretch: [2, 0.8, 0.8] })),
  city_asleep: recipe(9611, 0, (a) => cityBlock(a, 0x2a3350)),
  ...Object.fromEntries(CITY_LIGHTS.map((light, i) => [`city_${i}`, recipe(9611, 0, (a) => cityBlock(a, light))])),
  summer_car: recipe(9612, 0.4, summerCar),
  tram_hoop: recipe(9644, 0.3, hoop),
  platform_matchbox: recipe(9613, 0.4, (a) => {
    a.box([WIDE, DEEP, 0.7], [0, 0, -0.35], 0xe3cfa0, 0.03);
    a.box([WIDE - 0.4, 0.04, 0.5], [0, DEEP / 2 + 0.01, -0.36], 0x6b3a32);
    a.box([WIDE - 2.4, DEEP - 1.1, 0.012], [0.4, 0, 0], 0xb0322c);
    a.box([WIDE - 2.8, DEEP - 1.5, 0.012], [0.4, 0, 0.004], 0xf0dcae);
    a.write("SAFETY MATCHES", 0.8, [0.4, 0.2, 0.012], 0xb0322c, [-UP, 0, Math.PI], 0.012);
    a.write("40 STICKS", 0.42, [0.4, 1.35, 0.012], INK, [-UP, 0, Math.PI], 0.01);
    for (const x of SIDES) a.ring(0.7, 0.03, [0.4 + x * 4.6, 1.3, 0.012], 0xb0322c, 28, 4);
    for (let i = 0; i < 9; i += 1) a.box([1.2 + a.random() * 1.6, 0.014, 0.008], [-5.9 + a.random() * 0.5, -2.6 + i * 0.64, 0], blend(0xe3cfa0, INK, 0.25));
  }),
  platform_cigar: recipe(9614, 0.4, (a) => {
    a.box([WIDE, DEEP, 0.7], [0, 0, -0.35], 0xa8683a, 0.03);
    a.box([WIDE - 0.7, DEEP - 0.7, 0.014], [0, 0, 0], 0xc08a50);
    for (let i = 0; i < 15; i += 1) a.tube([-1, -0.35, 0.3, 1].map((share): Vec => [share * (WIDE / 2 - 0.5), -2.4 + i * 0.35 + Math.sin(share * 3 + i) * 0.05, 0.006]), 0.012, 0xa9743f, 3);
    a.ring(1.65, 0.05, [1, 0, 0.008], 0x7a2f22, 36, 3);
    a.ring(1.45, 0.025, [1, 0, 0.008], 0x7a2f22, 36, 3);
    a.write("LA MUSICA", 0.44, [1, -0.05, 0.008], 0x7a2f22, [-UP, 0, Math.PI], 0.01);
    a.write("NO. 4", 0.3, [1, 0.62, 0.008], 0x7a2f22, [-UP, 0, Math.PI], 0.01);
    for (const x of SIDES) for (const y of SIDES) {
      a.cylinder(0.11, 0.02, [x * (WIDE / 2 - 0.2), y * (DEEP / 2 - 0.2), 0], BRASS, 0.008, 14);
      a.box([0.14, 0.02, 0.006], [x * (WIDE / 2 - 0.2), y * (DEEP / 2 - 0.2), 0.02], INK, 0, { turn: [0, 0, x + y] });
    }
  }),
  platform_book: recipe(9615, 0.4, (a) => {
    a.box([WIDE, DEEP, 0.12], [0, 0, -0.06], 0x35507a, 0.03);
    a.box([WIDE - 0.3, DEEP - 0.2, 0.5], [0, 0, -0.37], 0xe9e0cc, 0);
    for (let i = 0; i < 5; i += 1) a.box([WIDE - 0.28, DEEP - 0.18, 0.01], [0, 0, -0.2 - i * 0.09], 0xc8bda4);
    a.box([WIDE, DEEP, 0.08], [0, 0, -0.68], 0x35507a, 0.02);
    a.box([WIDE - 1.2, 0.05, 0.006], [0, 2.2, 0.002], BRASS);
    a.box([WIDE - 1.2, 0.05, 0.006], [0, -2.2, 0.002], BRASS);
    a.write("LOST PROPERTY", 0.8, [0, 0.4, 0.004], BRASS, [-UP, 0, Math.PI], 0.01);
  }),
  platform_stone: recipe(9616, 0.4, (a) => {
    a.box([WIDE, DEEP, 0.7], [0, 0, -0.36], 0x9a958a, 0.02);
    for (let i = 0; i < 7; i += 1) for (let k = 0; k < 4; k += 1) a.box([1.94, 1.44, 0.05], [-6 + i * 2, -2.2 + k * 1.48, -0.02], blend(0x9a958a, WHITE, a.random() * 0.18), 0.02);
    a.box([WIDE, 0.3, 0.02], [0, DEEP / 2 - 0.25, 0.008], CREAM);
  }),
  chess_corner: recipe(9617, 0.4, (a) => {
    for (let i = 0; i < 4; i += 1) for (let k = 0; k < 3; k += 1) a.box([0.86, 0.86, 0.12], [(i - 1.5) * 0.87, (k - 1) * 0.87, 0.06], (i + k) % 2 ? 0x4a3226 : 0xe6d3ae, 0.02);
    for (const [x, y] of [[-1.3, 0.87], [1.3, 0.87], [-0.43, 0.87]] as const) turned(a, [[0.3, 0], [0.3, 0.1], [0.16, 0.24], [0.11, 0.7], [0.2, 0.78], [0.1, 0.84], [0.2, 1], [0.2, 1.14], [0, 1.28]], [x, y, 0.12], 0x33241c, 14);
  }),
  buffer_reel: recipe(9618, 0.4, (a) => {
    for (const z of [0, 1.3]) disc(a, 0.95, 0.16, [0, 0, z], OAK, 24, 0.04);
    for (let i = 0; i < 8; i += 1) a.ring(0.72 + (i % 2) * 0.03, 0.09, [0, 0, 0.24 + i * 0.14], 0xb0322c, 20, 4);
    a.cylinder(0.64, 1.14, [0, 0, 0.16], 0x9a2a26, 0, 20);
  }),
  brick_nook: recipe(9619, 0.4, (a) => {
    a.box([1.6, 0.9, 0.5], [0, 0.1, 0.25], 0x9a4c36, 0.05);
    a.box([0.7, 0.8, 0.5], [-0.5, 0.15, 0.76], 0xa8563c, 0.05);
  }),
  cigar_house: recipe(9620, 0.5, (a) => {
    a.box([3.2, 1.5, 1.9], [0, 0.2, 0.95], 0xb98a5a, 0.04);
    a.box([3.5, 1.9, 0.14], [0, 0.1, 1.98], 0xa8683a, 0.03, { turn: [-0.12, 0, 0] });
    a.box([0.62, 0.06, 1.15], [-0.8, -0.57, 0.6], GREEN, 0.02);
    a.cylinder(0.07, 0.05, [-0.58, -0.6, 0.6], BRASS, 0.01, 10, { turn: [UP, 0, 0] });
    for (const x of [0.25, 1.05]) {
      a.box([0.5, 0.04, 0.5], [x, -0.56, 1.1], 0xffd58a, 0, LIT);
      a.box([0.56, 0.06, 0.05], [x, -0.58, 1.1], CREAM);
      a.box([0.05, 0.06, 0.56], [x, -0.58, 1.1], CREAM);
    }
    a.cylinder(0.16, 0.7, [1.1, 0.5, 2], 0x7a7f86, 0.02, 12);
    a.write("FINE CIGARS", 0.24, [0.4, -0.56, 1.62], 0x6b2f22, [0, 0, 0], 0.012);
    for (const x of [-0.05, 1.35]) a.ball(0.16, [x, -0.75, 0.14], 0x5aa36a, 2);
  }),
  thimble_stove: recipe(9621, 0.4, (a) => {
    turned(a, [[0.36, 0], [0.4, 0.05], [0.3, 0.66], [0.2, 0.78], [0, 0.8]], [0, 0, 0], STEEL, 18);
    a.box([0.24, 0.05, 0.18], [0, -0.35, 0.28], 0xff8a3a, 0.02, LIT);
    a.tube([[0, 0.05, 0.75], [0, 0.05, 1.7], [0, 0.6, 1.9]], 0.07, IRON, 8);
  }),
  pin_cushion: recipe(9622, 0.4, (a) => {
    a.ball(1, [0, 0, 0.5], 0xb0322c, 3, { stretch: [1.1, 1.1, 0.62] });
    for (let i = 0; i < 9; i += 1) {
      const turn = i * 2.4;
      const reach = 0.25 + (i % 3) * 0.24;
      const [x, y] = [Math.cos(turn) * reach, Math.sin(turn) * reach];
      a.tube([[x, y, 0.8], [x * 1.5, y * 1.5, 1.75]], 0.016, STEEL, 5);
      a.ball(0.09, [x * 1.5, y * 1.5, 1.78], any(a, [0xf0c04c, 0x3f86b8, 0xe9dcc0, 0x5aa36a]), 2);
    }
  }),
  lost_heap: recipe(9623, 0.5, heap),
  lost_counter: recipe(9624, 0.4, (a) => {
    a.box([3, 0.9, 1], [0, 0, 0.5], WALNUT, 0.03);
    a.box([3.2, 1.1, 0.08], [0, 0, 1.04], OAK, 0.02);
    for (let i = 0; i < 6; i += 1) a.box([0.42, 0.03, 0.3], [-1.2 + i * 0.48, -0.46, 0.55], 0xe9dcc0, 0.01);
    turned(a, [[0.14, 0], [0.16, 0.05], [0.11, 0.12], [0.02, 0.16], [0, 0.2]], [1, -0.1, 1.08], BRASS, 14);
  }),
  lamp_post: recipe(9625, 0.4, (a) => {
    turned(a, [[0.22, 0], [0.22, 0.12], [0.07, 0.3], [0.05, 3], [0.1, 3.06], [0, 3.1]], [0, 0, 0], GREEN, 12);
    a.tube([[0, 0, 2.95], [0, -0.4, 3.35], [0, -0.85, 3.2]], 0.035, GREEN, 7);
    turned(a, [[0.06, 0.26], [0.34, 0.08], [0.36, 0]], [0, -0.88, 2.92], GREEN, 16);
    a.ball(0.15, [0, -0.88, 2.94], 0xffe6b0, 2, LIT);
  }),
  timetable: recipe(9626, 0.3, (a) => {
    for (const x of SIDES) a.box([0.09, 0.09, 2.3], [x * 0.7, 0, 1.15], GREEN, 0.015);
    a.box([1.5, 0.08, 1.4], [0, 0, 1.55], GREEN, 0.02);
    a.box([1.34, 0.02, 1.24], [0, -0.045, 1.55], CREAM);
    a.write("4  SOMEONE", 0.15, [0, -0.06, 2.02], GREEN, [0, 0, 0], 0.01);
    ["4   5:12", "4   5:12"].forEach((line, i) => a.write(line, 0.12, [-0.1, -0.06, 1.76 - i * 0.2], INK, [0, 0, 0], 0.008));
    a.write("1     -", 0.12, [-0.14, -0.06, 1.05], 0x8a8478, [0, 0, 0], 0.008);
  }),
  spare_cap: TRAM_DRIVER_PROPS.tram_cap!,
  signal_post: recipe(9627, 0.3, (a) => {
    turned(a, [[0.2, 0], [0.06, 0.2], [0.05, 3.4], [0, 3.45]], [0, 0, 0], IRON, 12);
    a.box([0.62, 0.2, 1.7], [0, 0, 2.75], IRON, 0.06);
    for (const z of [2.25, 2.75, 3.25]) a.ring(0.21, 0.035, [0, -0.11, z], STEEL, 18, 5, [UP, 0, 0]);
  }),
  signal_red: recipe(9628, 0, signalLamp(0xd4342a)),
  signal_clear: recipe(9628, 0, signalLamp(0x4fd06a)),
  pawn: recipe(9629, 0.4, pawn),
  thimble_lady: recipe(9630, 0.4, seamstress),
  tin_mouse: recipe(9631, 0.4, tinMouse),
  bench_place: recipe(9642, 0, (a) => a.box([0.04, 0.04, 0.01], [0, 0, -0.4], INK)),
  crown: recipe(9632, 0.2, crown),
  needle: recipe(9633, 0.2, (a) => {
    turned(a, [[0, 0], [0.012, 0.12], [0.019, 0.5], [0.021, 1], [0.024, 1.06]], [0, 0, 0], 0xe8edf0, 12, ROUND);
    a.at([0, 0, 1.13], [0, 0, 0], () => a.tube(Array.from({ length: 12 }, (_, i): Vec => [Math.cos((i / 12) * TAU) * 0.026, 0, Math.sin((i / 12) * TAU) * 0.075]), 0.011, 0xe8edf0, 6, { isClosed: true }));
    a.tube(Array.from({ length: 16 }, (_, i): Vec => [Math.sin(i * 0.7) * 0.07 + i * 0.012, Math.cos(i * 0.9) * 0.04, 1.13 - i * 0.045]), 0.009, 0xb0322c, 5);
  }),
  wind_key: recipe(9634, 0.2, (a) => {
    turned(a, [[0.034, 0], [0.034, 0.16], [0.05, 0.17], [0.05, 0.19], [0.036, 0.2], [0.036, 0.23]], [0, 0, 0], BRASS, 14);
    a.box([0.036, 0.036, 0.05], [0, 0, 0.02], 0x8a6a30, 0.004);
    for (const side of SIDES) {
      a.tube(Array.from({ length: 14 }, (_, i): Vec => [side * (0.115 - Math.cos((i / 14) * TAU) * 0.115), 0, 0.31 + Math.sin((i / 14) * TAU) * (0.1 + (i < 7 ? 0.02 : 0))]), 0.027, BRASS, 8, { isClosed: true });
      a.ball(0.03, [side * 0.03, 0, 0.235], 0xe0bb68, 2);
    }
  }),
  tag_pawn: recipe(9635, 0.1, (a) => tag(a, "CROWN", "DEPOT")),
  tag_thimble: recipe(9636, 0.1, (a) => tag(a, "NEEDLE", "SORRY")),
  tag_mouse: recipe(9637, 0.1, (a) => tag(a, "KEY", "HOME")),
  stop_pole: recipe(9643, 0.3, stopPole),
  name_depot: recipe(9638, 0.3, (a) => nameBoard(a, "DEPOT")),
  name_home: recipe(9639, 0.3, (a) => nameBoard(a, "HOME")),
  name_sorry: recipe(9640, 0.3, (a) => nameBoard(a, "SORRY")),
  name_someone: recipe(9641, 0.3, (a) => nameBoard(a, "SOMEONE")),
} as const satisfies Recipes;

const FROM_THE_FLAT = ["tram_front", "tram_controller", "tram_crank", "tram_stool", "tram_gong", "tram_gong_cord", "tram_bench", ...DESTINATIONS.map((_, i) => `tram_roll_${i}`)];

export const MODELS: Recipes = { ...Object.fromEntries(FROM_THE_FLAT.map((name) => [name, TRAM_DRIVER_PROPS[name]!])), ...OWN };
