import type { Recipes } from "../../../../venues/venue.ts";
import { Carver } from "../../../../world/carver.ts";
import { blend, type Vec } from "../../../../world/sculptor.ts";
import { along, any, BRASS, CREAM, disc, IRON, LIT, OAK, SIDES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "../../../../world/shopJoinery.ts";
import { SYNTH_BUILDER_PROPS } from "../../../props/synthBuilder.ts";
import { BARS, CELL, DECK, DOOR, HALL, STUDIO } from "./sizes.ts";

const BOARD = 0x1f5a44;
const MASK = 0x17463a;
const COPPER = 0xd9a35a;
const INK = 0x14161c;
const TEAL = 0x40e0c8;
const PINK = 0xff5fa8;
const AMBER = 0xffb13c;
const TAPE = 0x4a2c1e;
const ALUMINIUM = 0xc3c7cb;
const LEDS = [0xff4f6d, TEAL, AMBER, 0x7f8cff] as const;
const CORDS = [0xe8483f, 0xf4c430, 0x3fa7d6] as const;
const ROUND = { smooth: 60 } as const;

const recipe = (seed: number, reach: number, draw: (a: Carver) => void) => () => {
  const a = new Carver(seed, reach);
  draw(a);
  return a.standAs([]);
};

function screw(a: Carver, at: Vec, radius: number, turn: Vec = [0, 0, 0]): void {
  a.at(at, turn, () => {
    disc(a, radius, radius * 0.4, [0, 0, 0], STEEL, 10, radius * 0.15);
    a.box([radius * 1.5, radius * 0.24, 0.004], [0, 0, radius * 0.4], INK);
  });
}

function trace(a: Carver, path: readonly (readonly [number, number])[], wide: number, z: number): void {
  for (const [i, [x, y]] of path.slice(1).entries()) {
    const [fromX, fromY] = path[i]!;
    const long = Math.hypot(x - fromX, y - fromY);
    a.box([long + wide, wide, 0.012], [(x + fromX) / 2, (y + fromY) / 2, z], COPPER, 0, { turn: [0, 0, Math.atan2(y - fromY, x - fromX)] });
  }
  for (const [x, y] of [path[0]!, path.at(-1)!]) turned(a, [[wide * 1.5, 0], [wide * 1.5, 0.014], [wide * 0.7, 0.014]], [x, y, z], COPPER, 10);
}

function rackBack(a: Carver): void {
  const [wide, high] = [8, 7];
  a.box([wide, 0.3, high], [0, 0.2, high / 2 - 1.5], 0x2a2622, 0.04);
  for (const x of [-3.9, -1.95, 1.95, 3.9]) a.box([0.24, 0.42, high], [x, 0.08, high / 2 - 1.5], WALNUT, 0.03);
  for (const [row, z] of [-0.9, 1.35, 3.6].entries()) {
    a.box([wide, 0.12, 0.16], [0, -0.02, z], STEEL, 0.02);
    for (let i = 0; i < 5; i += 1) screw(a, [-3 + i * 1.5, -0.08, z], 0.055, [UP, 0, 0]);
    let x = -3.5;
    while (x < 3.3) {
      const width = 1.1 + a.random() * 0.8;
      const middle = x + width / 2;
      a.box([width - 0.1, 0.05, 1.75], [middle, -0.06, z + 1.12], a.random() < 0.6 ? BOARD : 0x2c3e6a, 0.01);
      for (let part = 0; part < 4; part += 1) {
        const at: Vec = [middle + (a.random() - 0.5) * width * 0.5, -0.12, z + 0.55 + part * 0.36];
        if (part % 2) a.box([0.34, 0.1, 0.16], at, INK, 0.015);
        else a.cylinder(0.08, 0.2, at, any(a, [0x3f86b8, 0x23262f, 0xc98a45]), 0.02, 10, { turn: [UP, 0, 0] });
      }
      if (row === 1 || a.random() < 0.4) a.ball(0.035, [middle, -0.11, z + 0.36], any(a, LEDS), 1, LIT);
      x += width;
    }
  }
  for (const [i, x] of [-1.2, 1.25].entries()) {
    const ribbon = Array.from({ length: 8 }, (_, k): Vec => [x + Math.sin(k * 0.9 + i) * 0.12, -0.3 - Math.sin((k / 7) * Math.PI) * 0.25, 5 - k * 0.82]);
    for (let strand = 0; strand < 5; strand += 1) a.tube(ribbon.map(([px, y, z]): Vec => [px + strand * 0.07, y, z]), 0.036, strand === 0 ? 0xd4443f : 0x9aa0a6, 4);
  }
  a.box([1.5, 0.02, 0.05], [0, -0.16, 2.72], TEAL, 0, LIT);
  for (const x of SIDES) a.box([0.05, 0.02, 2.7], [x * 0.75, -0.16, 1.36], TEAL, 0, LIT);
}

function deck(a: Carver): void {
  const { half, lip, lipDeep, deep } = DECK;
  const middle = (lipDeep + deep) / 2;
  a.box([half * 2, deep - lipDeep, 0.14], [0, middle, -0.07], BOARD, 0.02);
  a.box([lip * 2, lipDeep + 0.04, 0.14], [0, lipDeep / 2, -0.07], BOARD, 0.02);
  a.box([half * 2 - 0.06, deep - lipDeep - 0.06, 0.1], [0, middle, -0.18], 0xb79a62, 0.02);
  trace(a, [[-1.5, 1], [-1.1, 1.4], [-1.1, 2.9]], 0.05, 0);
  trace(a, [[-1.3, 0.9], [-0.9, 1.3], [-0.9, 2.2], [-0.4, 2.7]], 0.05, 0);
  trace(a, [[1.5, 0.9], [1.5, 1.8], [1.1, 2.2], [1.1, 2.9]], 0.05, 0);
  trace(a, [[-0.6, 0.12], [-0.6, 1.1], [0.5, 2.2], [0.5, 2.9]], 0.07, 0);
  trace(a, [[0.6, 0.12], [0.6, 1.2], [0.9, 1.5]], 0.07, 0);
  a.write("U1", 0.26, [1.15, 1.35, 0.004], CREAM, [-UP, 0, 0], 0.012);
  for (const x of SIDES) for (const y of [lipDeep + 0.2, deep - 0.2]) {
    screw(a, [x * (half - 0.2), y, 0], 0.11);
    a.cylinder(0.13, 6.9, [x * (half - 0.2), y, -7.1], BRASS, 0, 6);
  }
}

function step(a: Carver, cap: number, isLit: boolean): void {
  const size = CELL - 0.1;
  a.box([size, size, 0.2], [0, 0, -0.32], INK, 0.05);
  a.box([size - 0.08, size - 0.08, 0.26], [0, 0, -0.14], cap, 0.11, isLit ? LIT : {});
  a.box([size - 0.34, size - 0.34, 0.012], [0, 0, -0.008], blend(cap, WHITE, 0.25), 0.004, isLit ? LIT : {});
  a.box([0.62, 0.62, 6.4], [0, 0, -3.62], 0x23262f, 0.05);
  for (const x of SIDES) for (const y of SIDES) turned(a, [[0.06, 0], [0.06, 0.5]], [x * 0.7, y * 0.7, -0.9], STEEL, 8);
  a.ring(0.42, 0.06, [0, 0, -0.62], STEEL, 16, 6);
}

function valve(a: Carver): void {
  turned(a, [[0.86, 0], [0.86, 0.9], [0.8, 1], [0.8, 1.15], [0.72, 1.2], [0, 1.2]], [0, 0, 0], INK, 28);
  a.ring(0.83, 0.03, [0, 0, 1], BRASS, 28, 5);
  for (let i = 0; i < 8; i += 1) a.cylinder(0.05, 0.9, [Math.cos((i / 8) * TAU) * 0.42, Math.sin((i / 8) * TAU) * 0.42, 1.2], STEEL, 0, 6);
  for (const z of [2.1, 9.3]) turned(a, [[0.76, 0], [0.76, 0.07], [0, 0.07]], [0, 0, z], 0xe9e4d6, 20);
  turned(a, [[0.52, 2.2], [0.52, 9.2]], [0, 0, 0], 0x6d737c, 20, ROUND);
  for (let i = 0; i < 4; i += 1) a.box([0.5, 0.06, 6.9], [Math.cos((i / 4) * TAU) * 0.55, Math.sin((i / 4) * TAU) * 0.55, 5.7], 0x565c66, 0.01, { turn: [0, 0, (i / 4) * TAU] });
  for (const z of [3.2, 5, 7.05, 8]) for (let i = 0; i < 4; i += 1) {
    const turn = (i + 0.5) * (TAU / 4);
    a.box([0.2, 0.03, 0.75], [Math.cos(turn) * 0.525, Math.sin(turn) * 0.525, z], 0xff9a3c, 0.01, { ...LIT, turn: [0, 0, turn + UP] });
  }
  a.tube(Array.from({ length: 34 }, (_, i): Vec => [Math.cos(i * 0.9) * 0.2, Math.sin(i * 0.9) * 0.2, 9.35 + i * 0.028]), 0.035, 0xffc27a, 6, LIT);
  for (const x of SIDES) a.tube([[x * 0.6, 0, 9.3], [x * 0.6, 0, 10.4], [x * 0.2, 0, 10.7]], 0.03, STEEL, 6);
  turned(a, [[0.84, 9.9], [0.83, 10.4], [0.7, 10.9], [0.42, 11.25], [0.16, 11.4], [0.1, 11.62], [0, 11.7]], [0, 0, 0], 0xaeb6c2, 28, ROUND);
  for (let i = 0; i < 12; i += 1) a.box([0.018, 0.018, 8.8], [Math.cos((i / 12) * TAU) * 0.85, Math.sin((i / 12) * TAU) * 0.85, 5.6], 0x9fc4d6);
}

function doorFrame(a: Carver): void {
  const { half, high } = DOOR;
  const wide = DECK.half + 0.5;
  const side = wide - half;
  for (const x of SIDES) {
    a.box([side, 0.3, high + 1], [x * (half + side / 2), 0, (high + 1) / 2 - 0.2], 0x5c6a82, 0.04);
    a.box([0.07, 0.34, high], [x * (half + 0.05), 0, high / 2], ALUMINIUM, 0.015);
    for (let i = 0; i < 9; i += 1) a.box([i % 4 ? 0.14 : 0.3, 0.02, 0.03], [x * (half + 0.4), -0.16, 0.24 + i * 0.27], CREAM);
    for (const z of [0.2, high + 0.6]) screw(a, [x * (wide - 0.22), -0.15, z], 0.08, [UP, 0, 0]);
  }
  a.box([half * 2 + 0.1, 0.3, 0.8], [0, 0, high + 0.4], 0x5c6a82, 0.04);
  a.box([1.7, 0.06, 0.46], [0, -0.16, high + 0.33], INK, 0.03);
  a.write("4 5 6 7", 0.17, [0, -0.17, high + 0.68], CREAM, [0, 0, 0], 0.012);
}

function faderDoor(a: Carver): void {
  const wide = DOOR.half * 2 - 0.04;
  a.box([wide, 0.16, 2.46], [0, 0, 1.23], 0x30343e, 0.05);
  for (const face of SIDES) {
    for (let i = 0; i < 11; i += 1) if (i !== 5) a.box([wide - 0.16, 0.07, 0.09], [0, face * 0.1, 0.24 + i * 0.2], 0x3c414d, 0.025);
    a.box([wide - 0.1, 0.05, 0.08], [0, face * 0.11, 1.24], WHITE, 0.01, LIT);
  }
}

function gauge(a: Carver, color: number, isLit: boolean): void {
  a.ring(0.13, 0.028, [0, 0, 0], STEEL, 18, 6, [UP, 0, 0]);
  a.ball(0.12, [0, 0, 0], color, 2, { stretch: [1, 0.7, 1], ...(isLit ? LIT : {}) });
}

function gangway(a: Carver): void {
  const long = BARS.from - DOOR.at + 0.02;
  for (let i = 0; i < 12; i += 1) a.cylinder(0.078, long, [(i - 5.5) * 0.152, 0, -0.078], i === 0 ? 0xd4443f : i % 2 ? 0xa4a9ae : 0x92979d, 0, 8, { turn: [UP, 0, 0] });
  for (const y of [-0.3, -long + 0.25]) {
    a.box([2, 0.3, 0.16], [0, y, -0.2], INK, 0.03);
    a.box([2.04, 0.12, 0.05], [0, y, -0.02], 0x30343e, 0.015);
  }
  for (const x of SIDES) a.tube([[x * 0.98, -0.3, -0.2], [x * 1.05, -1.2, -1.4], [x * 0.95, -long + 0.25, -0.2]], 0.06, INK, 7);
}

function bar(a: Carver): void {
  const [wide, deep] = [BARS.half * 2, BARS.deep - 0.05];
  a.box([wide, deep, BARS.tall], [0, 0, -BARS.tall / 2 - 0.05], 0x231c2e, 0.04);
  a.box([wide - 0.06, deep - 0.06, 0.1], [0, 0, -0.05], 0x3a2f4a, 0.03);
  a.box([wide - 0.3, 0.06, 0.014], [0, deep / 2 - 0.1, 0], PINK, 0, LIT);
  for (const y of [-0.22, 0, 0.22]) a.box([wide - 0.5, 0.05, 0.014], [0, y, 0], 0x54466a, 0.004);
  for (let i = 0; i < 9; i += 1) for (const face of SIDES) a.box([wide - 0.5, 0.03, 0.2], [0, face * (deep / 2 + 0.005), -0.36 - i * 0.34], blend(PINK, 0x5a6aff, i / 8), 0.01, LIT);
}

function knob(a: Carver): void {
  turned(a, [[0.42, 0], [0.42, 0.05], [0.36, 0.09]], [0, 0, 0], ALUMINIUM, 32, { turn: [UP, 0, 0] });
  const grip = Array.from({ length: 40 }, (_, i): readonly [number, number] => {
    const r = i % 2 ? 0.345 : 0.31;
    return [Math.cos((i / 40) * TAU) * r, Math.sin((i / 40) * TAU) * r];
  });
  a.at([0, -0.09, 0], [UP, 0, 0], () => a.plate(grip, 0.26, [0, 0, 0], INK, 0.03));
  turned(a, [[0.26, 0], [0.25, 0.02], [0, 0.025]], [0, -0.35, 0], ALUMINIUM, 28, { turn: [UP, 0, 0], ...ROUND });
  a.box([0.035, 0.02, 0.22], [0, -0.375, 0.13], WHITE, 0.006, LIT);
}

function knobStand(a: Carver, label: string, foot: number): void {
  a.box([1.02, 0.2, 1.36], [0, 0.16, 1.08], 0xd9d6cc, 0.03);
  a.box([0.24, 0.16, 0.5 - foot], [0, 0.18, (0.5 + foot) / 2], IRON, 0.02);
  a.box([0.7, 0.6, 0.06], [0, 0.18, foot + 0.03], IRON, 0.02);
  for (let i = 0; i <= 10; i += 1) {
    const turn = -2.2 + (i / 10) * 4.4;
    a.box([0.018, 0.012, i % 5 ? 0.05 : 0.09], [Math.sin(turn) * 0.48, 0.055, 1 + Math.cos(turn) * 0.48], INK, 0, { turn: [0, turn, 0] });
  }
  a.write(label, 0.14, [0, 0.055, 1.64], INK, [0, 0, 0], 0.01);
  for (const x of SIDES) for (const z of [0.5, 1.66]) screw(a, [x * 0.43, 0.06, z], 0.03, [UP, 0, 0]);
}

function scope(a: Carver): void {
  a.box([9, 0.8, 5.6], [0, 0.4, 2.8], 0x9aa39c, 0.12);
  a.box([6.4, 0.2, 4.4], [-1, -0.02, 2.9], INK, 0.12);
  a.box([6, 0.04, 4], [-1, -0.13, 2.9], 0x0d2a22, 0.02);
  for (let i = 1; i < 10; i += 1) a.box([0.016, 0.01, 3.9], [-4 + i * 0.6, -0.155, 2.9], 0x2a6a54);
  for (let i = 1; i < 7; i += 1) a.box([5.9, 0.01, 0.016], [-1, -0.155, 0.9 + i * 0.571], 0x2a6a54);
  a.tube(Array.from({ length: 61 }, (_, i): Vec => [-3.95 + i * 0.0983, -0.18, 2.9 + Math.sin(i * 0.314) * 1.35]), 0.04, 0x7dffb8, 5, LIT);
  for (const [x, z, r] of [[2.95, 4.5, 0.42], [3.85, 4.5, 0.26], [2.95, 3.2, 0.42], [3.85, 3.2, 0.26], [2.75, 1.9, 0.24], [3.4, 1.9, 0.24], [4.05, 1.9, 0.24]] as const) {
    turned(a, [[r, 0], [r * 0.94, 0.24], [r * 0.8, 0.3], [0, 0.3]], [x, 0, z], INK, 22, { turn: [UP, 0, 0] });
    a.box([0.04, 0.02, r * 0.8], [x, -0.31, z + r * 0.4], WHITE);
  }
  for (const x of [2.75, 3.4, 4.05]) a.ring(0.17, 0.05, [x, -0.05, 0.8], STEEL, 18, 6, [UP, 0, 0]);
  a.ball(0.09, [4.15, -0.04, 5.2], 0xff4f6d, 2, LIT);
}

function board(a: Carver): void {
  a.box([8, 8, 0.16], [0, 0, -0.08], MASK);
  for (let i = 0; i < 9; i += 1) {
    const [x, y, side] = [-3.6 + i * 0.85, -3.7 + a.random() * 1.6, a.random() < 0.5 ? -1 : 1];
    const [first, second] = [1.4 + a.random() * 1.8, 0.5 + a.random() * 0.8];
    trace(a, [[x, y], [x, y + first], [x + side * second * 0.6, y + first + second], [x + side * second * 0.6, Math.min(3.8, y + first + second + 1.2 + a.random() * 2)]], 0.07, 0.002);
  }
  for (let i = 0; i < 9; i += 1) {
    const at: Vec = [(a.random() - 0.5) * 7, (a.random() - 0.5) * 7, 0.12];
    const turn: Vec = [0, 0, Math.floor(a.random() * 4) * UP];
    a.box([0.5, 0.26, 0.2], at, any(a, [INK, 0xc9a77a, 0x7a5a3a]), 0.02, { turn });
    a.at(at, turn, () => {
      for (const x of SIDES) a.box([0.1, 0.28, 0.22], [x * 0.24, 0, 0], STEEL, 0.02);
    });
  }
  for (let i = 0; i < 4; i += 1) {
    const at: Vec = [(a.random() - 0.5) * 7, (a.random() - 0.5) * 7, 0.1];
    a.box([0.34, 0.2, 0.14], at, any(a, LEDS), 0.04, LIT);
  }
}

function can(a: Carver): void {
  const color = 0x27406e;
  turned(a, [[0.94, 0], [1, 0.08], [1, 0.3], [0.94, 0.38], [1, 0.46], [1, 2.86], [0.95, 2.96]], [0, 0, 0], color, 30, ROUND);
  turned(a, [[0.95, 0], [0.88, 0.03], [0, 0.01]], [0, 0, 2.96], ALUMINIUM, 30);
  for (const turn of [0, UP]) a.box([1.3, 0.05, 0.03], [0, 0, 2.985], 0x8b9096, 0, { turn: [0, 0, turn] });
  for (let i = 0; i < 6; i += 1) a.box([0.02, 0.34, 0.36], [1.0, 0, 0.7 + i * 0.4], i % 2 ? 0xe9e4d6 : 0xc4ccd8, 0, { turn: [0, 0, 0] });
  a.at([0, 0, 1.75], [0, 0, 0], () => a.write("470", 0.42, [0, -1.0, 0], CREAM, [0, 0, 0], 0.02));
}

function chip(a: Carver): void {
  a.box([3.2, 1.3, 0.62], [0, 0, 0.72], 0x1c1e24, 0.05);
  a.cylinder(0.16, 0.02, [-1.3, 0, 1.022], 0x0c0d10, 0, 14);
  a.write("CEM 3340", 0.3, [0.15, 0.1, 1.034], 0xb8bcc2, [-UP, 0, 0], 0.012);
  a.write("8 1 7", 0.2, [0.15, -0.34, 1.034], 0x8a9096, [-UP, 0, 0], 0.01);
  for (let i = 0; i < 8; i += 1) for (const side of SIDES) {
    const x = -1.33 + i * 0.38;
    a.box([0.17, 0.2, 0.07], [x, side * 0.72, 0.74], STEEL, 0.01);
    a.box([0.15, 0.06, 0.74], [x, side * 0.81, 0.38], STEEL, 0.01, { turn: [side * -0.08, 0, 0] });
  }
}

function coil(a: Carver): void {
  a.ring(0.92, 0.36, [0, 0, 0.42], 0x3a3f36, 28, 10);
  for (let i = 0; i < 26; i += 1) {
    const turn = (i / 26) * TAU * 0.86;
    a.at([Math.cos(turn) * 0.92, Math.sin(turn) * 0.92, 0.42], [0, 0, turn], () => a.ring(0.42, 0.05, [0, 0, 0], 0xc8723a, 12, 5, [UP, 0, 0]));
  }
  for (const y of SIDES) a.tube([[1.2, y * 0.3 - 0.3, 0.4], [1.6, y * 0.3 - 0.3, 0.3], [1.7, y * 0.3 - 0.3, 0]], 0.05, 0xc8723a, 6);
}

function resistor(a: Carver): void {
  const profile = [[0, -1], [0.2, -1], [0.34, -0.94], [0.38, -0.8], [0.36, -0.62], [0.29, -0.5], [0.29, 0.5], [0.36, 0.62], [0.38, 0.8], [0.34, 0.94], [0.2, 1], [0, 1]] as const;
  a.at([0, 0, 0.9], [0, UP, 0], () => {
    turned(a, profile, [0, 0, 0], 0xd9c3a0, 20, ROUND);
    for (const [i, z] of [-0.76, -0.3, 0, 0.3].entries()) turned(a, [[i === 0 ? 0.392 : 0.302, 0], [i === 0 ? 0.392 : 0.302, 0.13]], [0, 0, z - 0.065], [0xf4c430, 0x8a68b8, 0xe8483f, 0xc9a053][i]!, 20, ROUND);
  });
  for (const x of SIDES) a.tube([[x, 0, 0.9], [x * 1.35, 0, 0.9], [x * 1.5, 0, 0.75], [x * 1.5, 0, 0]], 0.055, STEEL, 7);
}

function filmCap(a: Carver): void {
  a.box([1.7, 0.6, 1.3], [0, 0, 0.95], 0xb8402e, 0.09);
  a.box([1.74, 0.64, 0.1], [0, 0, 0.42], blend(0xb8402e, INK, 0.3), 0.03);
  a.write("0.1", 0.42, [0, -0.31, 1.12], CREAM, [0, 0, 0], 0.018);
  a.write("K 63V", 0.2, [0, -0.31, 0.7], CREAM, [0, 0, 0], 0.012);
  for (const x of SIDES) a.cylinder(0.05, 0.4, [x * 0.6, 0, 0], STEEL, 0, 8);
}

function cord(a: Carver, color: number, sag: number): void {
  const path = Array.from({ length: 15 }, (_, i): Vec => {
    const t = i / 14;
    return [Math.sin(t * 2.4) * sag, Math.sin(t * 3.1) * 0.5, 1.1 + t * t * 7.5];
  });
  a.tube(path, 0.17, color, 10, ROUND);
  turned(a, [[0.19, 1.15], [0.24, 1], [0.3, 0.9], [0.33, 0.2], [0.3, 0.1], [0, 0.1]].map(([r, z]) => [r!, z!] as const), [0, 0, 0], blend(color, INK, 0.25), 18, ROUND);
  for (let i = 0; i < 4; i += 1) a.ring(0.325, 0.025, [0, 0, 0.35 + i * 0.13], INK, 18, 5);
  turned(a, [[0.13, 0.1], [0.13, -0.3], [0.16, -0.32], [0.16, -0.38], [0.13, -0.4], [0.13, -0.8]], [0, 0, 0], ALUMINIUM, 16);
  turned(a, [[0.135, -0.8], [0.135, -0.86]], [0, 0, 0], INK, 16);
  turned(a, [[0.13, -0.86], [0.08, -0.98], [0.12, -1.06], [0.05, -1.2], [0, -1.22]], [0, 0, 0], BRASS, 16, ROUND);
}

function hallFloor(a: Carver): void {
  a.box([HALL.half * 2, 6.4, 0.2], [0, 0, -0.1], 0x5a4030, 0.02);
  for (let i = 0; i < 4; i += 1) a.box([2.44, 6.3, 0.02], [-3.75 + i * 2.5, 0, 0.004], i % 2 ? 0x6b4c38 : 0x634534, 0.006);
  a.box([0.5, 6.4, 0.012], [0, 0, 0.018], TAPE);
  for (const x of SIDES) a.box([0.03, 6.4, 0.014], [x * 0.27, 0, 0.018], COPPER);
  for (const x of [-4.8, -2.7, 2.7, 4.8]) for (const y of [-2.9, 2.9]) screw(a, [x, y, 0.014], 0.07);
}

function hallWall(a: Carver): void {
  const [wide, high] = [6.4, HALL.high];
  a.box([wide, 0.2, high], [0, 0.1, high / 2], WALNUT, 0.02);
  for (const x of [-3.05, -1.02, 1.02, 3.05]) a.box([0.12, 0.08, high], [x, -0.03, high / 2], blend(WALNUT, INK, 0.3), 0.02);
  for (const z of [0.12, 1.2, high - 0.1]) a.box([wide, 0.1, 0.16], [0, -0.04, z], OAK, 0.02);
  a.box([1.8, 0.12, 1.3], [0, -0.05, 2.45], INK, 0.05);
  a.box([1.6, 0.02, 1.08], [0, -0.115, 2.47], 0xffdf9e, 0.01, LIT);
  a.tube(Array.from({ length: 13 }, (_, i): Vec => [Math.sin(-0.9 + i * 0.15) * 0.86, -0.13, 2.02 + Math.cos(-0.9 + i * 0.15) * 0.76]), 0.012, INK, 4);
  for (let i = 0; i <= 8; i += 1) {
    const turn = -0.9 + i * 0.225;
    a.box([0.02, 0.006, 0.1], [Math.sin(turn) * 0.92, -0.13, 2.02 + Math.cos(turn) * 0.82], i > 5 ? 0xd4443f : INK, 0, { turn: [0, turn, 0] });
  }
  a.box([0.022, 0.01, 0.78], [0.16, -0.14, 2.36], 0xd4443f, 0, { turn: [0, 0.42, 0] });
  a.write("VU", 0.16, [0, -0.13, 2.16], INK, [0, 0, 0], 0.01);
  for (const x of SIDES) for (let i = 0; i < 7; i += 1) a.box([1.3, 0.03, 0.05], [x * 2.03, -0.02, 1.7 + i * 0.26], blend(WALNUT, INK, 0.55), 0.012);
}

function hallFront(a: Carver): void {
  a.box([13, 0.3, 9.2], [0, 0.15, -4.75], WALNUT, 0.04);
  a.box([13.2, 0.44, 0.2], [0, 0.14, -0.1], OAK, 0.03);
  for (const x of [-4.4, 4.4]) {
    a.ring(1.7, 0.14, [x, -0.05, -4], INK, 32, 8, [UP, 0, 0]);
    turned(a, [[1.62, 0], [1.5, 0.12], [1.36, 0.02], [0.6, -0.5], [0.5, -0.5], [0.34, -0.36], [0, -0.3]], [x, -0.02, -4], 0x33363d, 30, { turn: [UP, 0, 0], ...ROUND });
  }
  for (let i = 0; i < 13; i += 1) a.box([0.06, 0.05, 8.9], [-6 + i, -0.02, -4.8], blend(WALNUT, INK, 0.35), 0.01);
}

function machine(a: Carver): void {
  const { half, high: tall } = HALL;
  const [door, lintel] = [DOOR.half, DOOR.high];
  const side = half - door;
  for (const x of SIDES) {
    a.box([side, 0.2, tall], [x * (door + side / 2), 0, tall / 2], ALUMINIUM, 0.03);
    a.box([0.1, 0.3, lintel], [x * (door + 0.05), 0, lintel / 2], INK, 0.03);
    for (const z of [0.2, tall - 0.2]) for (const far of [door + 0.3, half - 0.25]) screw(a, [x * far, -0.1, z], 0.09, [UP, 0, 0]);
    turned(a, [[0.34, 0], [0.34, 0.1], [0.2, 0.14], [0.2, 0.3], [0, 0.32]], [x * 3, -0.1, 2.55], INK, 22, { turn: [UP, 0, 0] });
    a.box([0.72, 0.36, 0.62], [x * 1.45, -0.16, 2.95], 0x30343e, 0.06);
    a.box([0.5, 0.04, 0.1], [x * 1.45, -0.35, 3.08], x < 0 ? 0xff4f6d : TEAL, 0.01, LIT);
    a.write(x < 0 ? "PLAY" : "REC", 0.17, [x * 1.45, -0.35, 2.84], CREAM, [0, 0, 0], 0.012);
    for (let i = 0; i < 6; i += 1) a.box([1.7, 0.02, 0.03], [x * 3.1, -0.11, 0.55 + i * 0.09], 0x9aa0a6);
  }
  a.box([door * 2 + 0.1, 0.2, tall - lintel], [0, 0, (tall + lintel) / 2], ALUMINIUM, 0.03);
  a.box([1.5, 0.08, 0.5], [0, -0.12, 3.85], INK, 0.04);
  a.write("DELAY 6 SEC", 0.17, [0, -0.17, 3.85], AMBER, [0, 0, 0], 0.014, LIT);
}

function reel(a: Carver): void {
  turned(a, [[1.08, 0], [1.08, 0.12], [0.45, 0.12]], [0, 0.02, 0], TAPE, 36, { turn: [UP, 0, 0] });
  for (let i = 0; i < 5; i += 1) a.ring(0.62 + i * 0.1, 0.008, [0, -0.105, 0], blend(TAPE, OAK, 0.3), 32, 3, [UP, 0, 0]);
  for (const r of [1.22, 0.42]) a.ring(r, 0.045, [0, -0.13, 0], ALUMINIUM, 30, 6, [UP, 0, 0]);
  for (let i = 0; i < 3; i += 1) {
    const turn = (i / 3) * TAU;
    a.box([0.34, 0.04, 0.86], [Math.sin(turn) * 0.82, -0.13, Math.cos(turn) * 0.82], ALUMINIUM, 0.015, { turn: [0, turn, 0] });
    a.cylinder(0.05, 0.03, [Math.sin(turn) * 0.24, -0.15, Math.cos(turn) * 0.24], INK, 0, 10, { turn: [UP, 0, 0] });
  }
  turned(a, [[0.4, 0], [0.38, 0.05], [0.14, 0.05], [0.14, 0.14], [0, 0.16]], [0, -0.12, 0], STEEL, 24, { turn: [UP, 0, 0] });
}

function tapePath(a: Carver): void {
  const strip = (from: Vec, to: Vec) => {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    a.box([Math.hypot(dx, dz), 0.26, 0.014], [(from[0] + to[0]) / 2, -0.24, (from[2] + to[2]) / 2], TAPE, 0, { turn: [0, -Math.atan2(dz, dx), 0] });
  };
  const points: readonly Vec[] = [[-3.9, 0, 1.82], [-2, 0, 2.6], [2, 0, 2.6], [3.9, 0, 1.82]];
  for (const [i, to] of points.slice(1).entries()) strip(points[i]!, to);
  for (const x of [-2, -0.7, 0.7, 2]) {
    turned(a, [[0.13, 0], [0.13, 0.05], [0.08, 0.06], [0.08, 0.34], [0.13, 0.35], [0.13, 0.4], [0, 0.41]], [x, -0.06, 2.52], STEEL, 16, { turn: [UP, 0, 0] });
  }
}

function shutter(a: Carver): void {
  const wide = DOOR.half * 2 - 0.04;
  for (let i = 0; i < 10; i += 1) a.cylinder(0.115, wide, [-wide / 2, 0, 0.13 + i * 0.247], i % 2 ? 0x30343e : 0x3a3f4a, 0.01, 10, { turn: [0, UP, 0] });
  for (const x of SIDES) a.box([0.09, 0.2, 2.48], [x * (wide / 2 - 0.05), 0, 1.24], STEEL, 0.02);
  for (const face of SIDES) for (let i = 0; i < 5; i += 1) a.box([0.24, 0.02, 0.09], [-0.64 + i * 0.32, face * 0.122, 1.24], i % 2 ? INK : AMBER, 0.004, { turn: [0, 0.6, 0] });
}

function plate(a: Carver, isDown: boolean): void {
  const drop = isDown ? 0.035 : 0.09;
  a.ring(0.64, 0.05, [0, 0, 0.03], INK, 32, 6);
  turned(a, [[0.58, 0], [0.58, drop], [0.54, drop + 0.02], [0, drop + 0.02]], [0, 0, 0], isDown ? 0xff7a5c : 0xb0362c, 32, isDown ? LIT : {});
  a.ring(0.4, 0.012, [0, 0, drop + 0.022], CREAM, 28, 4);
  for (const x of SIDES) a.leaf(0.26, 0.11, [x * 0.12, 0.13, drop + 0.024], [-UP, 0, 0], CREAM, CREAM, 0);
}

function studio(a: Carver): void {
  const { half } = STUDIO;
  const [deep, high, wall] = [STUDIO.to - STUDIO.from, 3.3, 0x34406a];
  a.box([half * 2, deep, 0.16], [0, -deep / 2, -0.08], 0x3a3038);
  for (let i = 0; i < 16; i += 1) a.box([0.385, deep - 0.02, 0.014], [-half + 0.2 + i * 0.4, -deep / 2, 0], blend(0x5a4a44, 0x46384a, a.random()), 0.004);
  for (const x of SIDES) {
    a.box([0.2, deep, high], [x * (half + 0.1), -deep / 2, high / 2], wall);
    a.box([0.05, deep, 0.2], [x * (half - 0.02), -deep / 2, 0.1], 0x22262f, 0.01);
    a.box([half - DOOR.half, 0.2, high], [x * (DOOR.half + (half - DOOR.half) / 2), 0, high / 2], wall);
    a.box([0.12, 0.3, DOOR.high], [x * (DOOR.half + 0.05), 0, DOOR.high / 2], 0x22262f, 0.02);
    a.box([0.2, 1.5, high], [x * (DOOR.half + 0.1), 0.72, high / 2], INK);
  }
  a.box([DOOR.half * 2, 0.2, high - DOOR.high], [0, 0, (high + DOOR.high) / 2], wall);
  a.box([DOOR.half * 2, 1.5, 0.16], [0, 0.72, -0.08], INK);
  a.box([half * 2, 0.2, high], [0, -deep - 0.1, high / 2], wall);
  a.box([half * 2, 0.05, 0.2], [0, -deep + 0.02, 0.1], 0x22262f, 0.01);
  for (const [x, y] of [[half - 0.01, -1.6], [half - 0.01, -2.3], [half - 0.01, -3.0]] as const) for (const z of [1.5, 2.1]) a.box([0.06, 0.6, 0.52], [x, y, z], z > 2 === y < -2 ? PINK : 0x23262f, 0.02);
}

function rug(a: Carver): void {
  for (const [i, color] of [0x8a3a5c, 0xf4c430, 0x40a89a, 0x34406a, 0xe9e2d2].entries()) disc(a, 1.15 - i * 0.22, 0.012 + i * 0.003, [0, 0, 0], color, 36, 0.004);
  for (let i = 0; i < 18; i += 1) a.box([0.12, 0.03, 0.008], [Math.cos((i / 18) * TAU) * 1.19, Math.sin((i / 18) * TAU) * 1.19, 0.006], 0xe9e2d2, 0, { turn: [0, 0, (i / 18) * TAU] });
}

const digit = (nth: number) => (a: Carver): void => a.write(String(nth + 1), 0.62, [0, 0, 0.006], INK, [-UP, 0, Math.PI], 0.035);

const OWN = {
  rack_back: recipe(9700, 0.6, rackBack),
  deck: recipe(9701, 0.4, deck),
  step_off: recipe(9702, 0.4, (a) => step(a, 0x3a4660, false)),
  step_on: recipe(9702, 0.4, (a) => step(a, 0x34c4ae, true)),
  step_now: recipe(9702, 0.4, (a) => step(a, 0xe8fff8, true)),
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`digit_${i}`, recipe(9704, 0, digit(i))])),
  valve: recipe(9705, 0.6, valve),
  door_frame: recipe(9706, 0.4, doorFrame),
  fader_door: recipe(9707, 0.3, faderDoor),
  gauge_dark: recipe(9708, 0, (a) => gauge(a, 0x4a2420, false)),
  gauge_lit: recipe(9708, 0, (a) => gauge(a, 0xffb13c, true)),
  gangway: recipe(9709, 0.3, gangway),
  bar: recipe(9710, 0.4, bar),
  knob: recipe(9711, 0.2, knob),
  rate_stand: recipe(9712, 0.3, (a) => knobStand(a, "RATE", -1.4)),
  delay_stand: recipe(9713, 0.3, (a) => knobStand(a, "DELAY", 0)),
  scope: recipe(9714, 0.6, scope),
  board: recipe(9715, 0.4, board),
  can: recipe(9717, 0.5, can),
  chip: recipe(9718, 0.5, chip),
  coil: recipe(9719, 0.4, coil),
  resistor: recipe(9720, 0.4, resistor),
  film_cap: recipe(9721, 0.4, filmCap),
  cord_a: recipe(9722, 0.4, (a) => cord(a, CORDS[0], 0.7)),
  cord_b: recipe(9723, 0.4, (a) => cord(a, CORDS[1], -0.9)),
  cord_c: recipe(9724, 0.4, (a) => cord(a, CORDS[2], 1.2)),
  hall_floor: recipe(9725, 0.5, hallFloor),
  hall_wall: recipe(9726, 0.5, hallWall),
  hall_front: recipe(9727, 0.6, hallFront),
  machine: recipe(9728, 0.4, machine),
  reel: recipe(9729, 0.3, reel),
  tape_path: recipe(9730, 0.2, tapePath),
  shutter: recipe(9731, 0.3, shutter),
  plate_up: recipe(9732, 0.2, (a) => plate(a, false)),
  plate_down: recipe(9732, 0.2, (a) => plate(a, true)),
  studio: recipe(9733, 0.6, studio),
  her_rug: recipe(9734, 0.1, rug),
  bank_lamp_a: recipe(9735, 0, (a) => a.ball(0.035, [0, 0, 0], AMBER, 2, LIT)),
  bank_lamp_b: recipe(9735, 0, (a) => a.ball(0.035, [0, 0, 0], TEAL, 2, LIT)),
} as const satisfies Recipes;

const FROM_THE_FLAT = ["synth_wall_0", "synth_sequencer", "synth_pad", "synth_pad_on", "synth_pad_now", "synth_plant", "synth_speaker", "synth_keys", "synth_lava", "synth_neon", "synth_crate"];

export const MODELS: Recipes = { ...Object.fromEntries(FROM_THE_FLAT.map((name) => [name, SYNTH_BUILDER_PROPS[name]!])), ...OWN };
