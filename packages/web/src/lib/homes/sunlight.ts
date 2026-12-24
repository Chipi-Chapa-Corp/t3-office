import type { Quad } from "../world/plan.ts";
import { blend } from "../world/sculptor.ts";
import type { Site } from "../world/site.ts";
import type { Window } from "./flat.ts";
import { type Decor, FLAT_PAINT, type Room } from "./rooms.ts";

type Spot = readonly [x: number, z: number];

export interface Sunward {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const LAID = {
  planks: { w: 0.19, d: Infinity, gap: 0.0114 },
  tiles: { w: 0.4, d: 0.4, gap: 0 },
} as const;
const TILE_BETWEEN = 0xd1c7b3;
const SUNLIGHT = 0xffe6ae;
const BRIGHT = 0.6;
const ABOVE_THE_FLOOR = 0.006;
const BAR = 0.05;
const RAIL = 0.62;
const GRAZING = 0.2;

function cut(shape: readonly Spot[], axis: 0 | 1, limit: number, keeps: 1 | -1): Spot[] {
  const past = (spot: Spot) => (spot[axis] - limit) * keeps;
  return shape.flatMap((from, i) => {
    const to = shape[(i + 1) % shape.length]!;
    const [a, b] = [past(from), past(to)];
    const share = a / (a - b);
    const crossing: Spot[] = a * b < 0 ? [[from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]] : [];
    return a >= 0 ? [from, ...crossing] : crossing;
  });
}

function within(shape: readonly Spot[], { x0, x1, z0, z1 }: Quad): Spot[] {
  return cut(cut(cut(cut(shape, 0, x0, 1), 0, x1, -1), 1, z0, 1), 1, z1, -1);
}

export function sunOnFloor(window: Window, room: Quad, sun: Sunward): readonly Spot[][] {
  const faces = window.z > (room.z0 + room.z1) / 2 ? 1 : -1;
  if (sun.y <= 0 || sun.z * faces < GRAZING || window.x < room.x0 || window.x > room.x1) return [];
  const land = (x: number, y: number): Spot => [x - (sun.x / sun.y) * y, window.z - (sun.z / sun.y) * y];
  const { x, y, w, h } = window;
  return [[x - w / 2, x], [x, x + w / 2]].flatMap(([left, right]) =>
    [[y, y + h * RAIL], [y + h * RAIL, y + h]].map(([low, high]) =>
      within([land(left! + BAR, low! + BAR), land(right! - BAR, low! + BAR), land(right! - BAR, high! - BAR), land(left! + BAR, high! - BAR)], room),
    ),
  );
}

function layCell(site: Site, shape: readonly Spot[], color: number): void {
  const at = (i: number) => [shape[i]![0], ABOVE_THE_FLOOR, shape[i]![1]] as const;
  for (let i = 1; i < shape.length - 1; i += 2) site.stone.quad(at(0), at(i), at(i + 1), at(Math.min(i + 2, shape.length - 1)), "inside", color, FLAT_PAINT);
}

export function layLight(site: Site, shape: readonly Spot[], { x0, z1 }: Quad, { floor, ground }: Decor): void {
  if (shape.length < 3) return;
  const { w, d, gap } = LAID[floor];
  const [xs, zs] = [shape.map(([x]) => x - x0), shape.map(([, z]) => z1 - z)];
  const cells = (values: readonly number[], size: number) => {
    const first = Math.floor(Math.min(...values) / size);
    return Array.from({ length: Math.floor(Math.max(...values) / size) - first + 1 }, (_, i) => first + i);
  };
  for (const column of cells(xs, w)) {
    for (const row of cells(zs, d)) {
      const near = d === Infinity ? -Infinity : z1 - row * d;
      const cell: Quad = { x0: x0 + column * w + gap, x1: x0 + (column + 1) * w, z0: d === Infinity ? -Infinity : near - d, z1: d === Infinity ? Infinity : near };
      const tone = floor === "tiles" && (column + row) % 2 !== 0 ? TILE_BETWEEN : ground;
      layCell(site, within(shape, cell), blend(tone, SUNLIGHT, BRIGHT));
    }
  }
}

export function letSunIn(site: Site, windows: readonly Window[], room: Room, sun: Sunward): void {
  for (const window of windows) for (const shape of sunOnFloor(window, room, sun)) layLight(site, shape, room, room.decor);
}
