import { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { any, IRON, SIDES, UP } from "../shopJoinery.ts";
import { inscribe } from "./joinery.ts";

const PLANKS = [0x8a6b48, 0x7a5c3d, 0x94744f, 0x6f5338] as const;
const DOOR = [0xa07d52, 0x93714a, 0xa98659] as const;
const ROOF = [0x5e4a35, 0x6b553c, 0x524130] as const;
const [ROOT, MOSS, LICHEN, ROPE, DARK] = [0x4a3826, 0x5d7d35, 0x7f9a48, 0xc0a878, 0x17110c] as const;
const HALF = 0.52;

function wall(a: Carver, width: number, count: number, high: (x: number) => number): void {
  const wide = width / count;
  for (let i = 0; i < count; i += 1) {
    const x = -width / 2 + (i + 0.5) * wide;
    const top = high(x) + (a.random() - 0.7) * 0.05;
    const color = any(a, PLANKS);
    const [half, out, lean] = [wide / 2 - 0.004, -0.02 + (a.random() - 0.5) * 0.014, (a.random() - 0.5) * 0.02];
    const rows = [-0.04, top].map((z) => [[-half, 0.03], [-half, out], [half, out], [half, 0.03]].map(([across, y]): Vec => [x + across! + (lean * z) / top, y!, z]));
    a.sheet(rows, [x, 1, 1], () => ({ color }));
  }
}

function moon(a: Carver, at: Vec): void {
  const arc = (radius: number, shift: number, reach: number, y: number) =>
    Array.from({ length: 9 }, (_, i): Vec => {
      const angle = Math.PI + (i / 8 - 0.5) * 2 * reach;
      return [Math.cos(angle) * radius + shift, y, Math.sin(angle) * radius];
    });
  a.at(at, [0, -0.3, 0], () => {
    a.sheet([arc(0.1, 0.03, 1.85, 0), arc(0.099, 0.078, 1.42, 0)], [0, 1, 0], () => ({ color: DARK }));
  });
}

function door(a: Carver): void {
  a.at([-0.33, -HALF - 0.035, 0.09], [0, 0, -0.1], () => {
    for (const [i, x] of [0.105, 0.33, 0.555].entries()) {
      a.box([i === 1 ? 0.232 : 0.206, 0.035, 1.74 - i * 0.025], [x, 0, 0.88 - i * 0.008], DOOR[i]!, 0.007, { foot: 0x6d5336 });
    }
    for (const z of [0.32, 1.36]) {
      a.box([0.62, 0.026, 0.1], [0.33, -0.029, z], DOOR[1], 0, { turn: [0, z > 1 ? 0.03 : -0.02, 0] });
      a.box([0.2, 0.012, 0.045], [0.08, -0.047, z], IRON);
      for (const x of [0.03, 0.14]) a.quad(0.016, 0.016, [x, -0.0535, z], 0x6b737e);
    }
    moon(a, [0.33, -0.021, 1.6]);
    a.tube([[0.6, -0.018, 0.94], [0.605, -0.06, 0.92], [0.603, -0.066, 0.82], [0.6, -0.018, 0.8]], 0.012, ROPE, 5);
  });
}

function roof(a: Carver): void {
  a.at([0, 0.01, 2.2], [0.2, 0.05, 0.02], () => {
    for (const y of [-0.42, 0.42]) a.box([1.3, 0.07, 0.07], [0, y, -0.03], ROOT);
    for (let i = 0; i < 7; i += 1) {
      const x = -0.63 + i * 0.21;
      a.box([0.225, 1.5 + a.random() * 0.12, 0.035], [x, (a.random() - 0.5) * 0.06, 0.026 + (i % 2) * 0.036], any(a, ROOF), i % 2 ? 0.008 : 0, { turn: [0, 0, (a.random() - 0.5) * 0.04] });
    }
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = [(a.random() - 0.5) * 1.3, (a.random() - 0.5) * 1.3];
      a.ball(0.07 + a.random() * 0.06, [x, y, 0.062], i % 3 ? MOSS : LICHEN, 1, { stretch: [1.3, 1.1, 0.42] });
    }
  });
}

function warning(a: Carver): void {
  a.at([0.96, -0.5, 0], [0.04, 0.07, 0.12], () => {
    a.cylinder(0.042, 1.24, [0, 0, -0.06], ROOT, 0.012, 7);
    a.plate([[-0.4, -0.05], [-0.37, -0.23], [0.02, -0.21], [0.38, -0.24], [0.41, 0.02], [0.37, 0.2], [-0.02, 0.23], [-0.39, 0.19]], 0.035, [0, -0.04, 0.98], 0xb39163, 0.006, { turn: [UP, 0, 0] });
    const paint = { color: 0x3f6d22 };
    inscribe(a, "BEWARE", 0.13, [0, -0.08, 1.075], paint, 0.022, [0, 0.05, 0]);
    inscribe(a, "OGRE", 0.18, [0.01, -0.08, 0.895], paint, 0.029, [0, -0.04, 0]);
  });
}

export function shrekOuthouse(): Carver {
  const a = new Carver(883, 0.35);
  a.at([0, 0, 0], [0, 0.035, 0.03], () => {
    const pitch = (y: number) => 2.14 + y * 0.2;
    a.at([0, HALF, 0], [0, 0, 0], () => wall(a, 1.06, 5, () => pitch(HALF)));
    for (const side of SIDES) a.at([side * HALF, 0, 0], [0, 0, side * UP], () => wall(a, 0.98, 5, (x) => pitch(side * x)));
    for (const side of SIDES) a.at([side * 0.43, -HALF, 0], [0, 0, 0], () => wall(a, 0.18, 1, () => pitch(-HALF)));
    a.box([0.7, 0.04, 0.24], [0, -HALF, 1.93], PLANKS[1], 0.007);
    a.box([0.92, 0.02, 1.9], [0, -HALF + 0.1, 0.98], DARK);
    a.box([0.84, 0.3, 0.09], [0, -HALF - 0.1, 0.045], PLANKS[3], 0.012);
    door(a);
    roof(a);
  });
  warning(a);
  for (const [x, y, size] of [[-0.6, -0.5, 0.13], [-0.64, 0.12, 0.1], [0.62, 0.35, 0.14], [0.6, -0.4, 0.09]] as const) {
    a.ball(size, [x, y, size * 0.35], a.random() < 0.5 ? 0x6d7168 : 0x5f635a, 1, { stretch: [1.2, 1, 0.75], rough: 0.14 });
  }
  return a;
}
