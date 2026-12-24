import type { Carver, Finish } from "../carver.ts";
import { blend, CHROME_CODE, LACQUER_CODE, type Vec } from "../sculptor.ts";
import { BRASS, CREAM, IRON, TAU, UP } from "../shopJoinery.ts";

export const GLOSSY: Finish = { code: LACQUER_CODE };
export const POLISHED: Finish = { code: CHROME_CODE };
export const INK = 0x3a3230;
export const PAPER = 0xf4ead2;

type Bend = readonly [x: number, y: number];

export function curved(points: readonly Vec[], steps: number): Vec[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const path = points.slice(1).flatMap((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return Array.from({ length: steps }, (__, k) => {
      const t = k / steps;
      return [0, 1, 2].map((axis) => 0.5 * (2 * b[axis]! + (c[axis]! - a[axis]!) * t + (2 * a[axis]! - 5 * b[axis]! + 4 * c[axis]! - d[axis]!) * t * t + (3 * b[axis]! - a[axis]! - 3 * c[axis]! + d[axis]!) * t ** 3)) as unknown as Vec;
    });
  });
  return [...path, points.at(-1)!];
}

export function arc(radius: number, from: number, to: number, steps: number): Bend[] {
  return Array.from({ length: steps + 1 }, (_, i): Bend => {
    const angle = from + ((to - from) * i) / steps;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
}

export function wrap(a: Carver, bend: readonly Bend[], low: number, high: number, color: number, finish: Finish = {}): void {
  a.sheet([low, high].map((z) => bend.map(([x, y]): Vec => [x, y, z])), [0, 0, (low + high) / 2], () => ({ color, code: finish.code }), 70);
}

export function screw(a: Carver, at: Vec, turn: Vec = [UP, 0, 0], color = BRASS): void {
  a.at(at, turn, () => {
    a.cylinder(0.006, 0.0025, [0, 0, 0], color, 0.001, 8, POLISHED);
    a.box([0.009, 0.0015, 0.001], [0, 0, 0.0025], blend(color, IRON, 0.7), 0, { turn: [0, 0, a.random() * TAU] });
  });
}

export function ticket(a: Carver, text: string, at: Vec, height: number, turn: Vec = [0, 0, 0]): void {
  const width = height * (0.62 * text.length + 0.5);
  a.at(at, turn, () => {
    a.box([width + 0.008, 0.004, height + 0.008], [0, 0, 0], BRASS, 0.001, POLISHED);
    a.quad(width, height, [0, -0.003, 0], CREAM);
    a.print(text, height * 0.58, [0, -0.004, 0], INK, [0, 0, 0], height * 0.045);
  });
}

export function planks(a: Carver, count: number, [width, depth, height]: Vec, at: Vec, color: number, finish: Finish = {}): void {
  for (let i = 0; i < count; i += 1) a.box([width / count, depth, height], [at[0] + ((i + 0.5) / count - 0.5) * width, at[1], at[2]], blend(color, i % 2 ? IRON : PAPER, a.random() * 0.12), 0.003, finish);
}

export function framed(a: Carver, width: number, height: number, at: Vec, color: number, turn: Vec, finish: Finish = {}): void {
  const rail = Math.min(0.06, width * 0.16);
  a.at(at, turn, () => {
    for (const side of [-1, 1]) {
      a.box([rail, 0.022, height], [(side * (width - rail)) / 2, -0.011, 0], color, 0.004, finish);
      a.box([width - rail * 2, 0.022, rail], [0, -0.011, (side * (height - rail)) / 2], color, 0.004, finish);
    }
    a.box([width - rail * 2 - 0.012, 0.028, height - rail * 2 - 0.012], [0, 0, 0], color, 0.0135, finish);
  });
}
