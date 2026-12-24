import type { Carver } from "../carver.ts";
import { advanceOf, STROKES } from "../lettering.ts";
import type { Skin } from "../mesh.ts";
import type { Vec } from "../sculptor.ts";

const FACES_FRONT: Vec = [0, 1, 0];
const SHARPEST = 0.45;

type Flat = readonly [across: number, up: number];

export interface Opening {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

function across(from: Flat, to: Flat): Flat {
  const [x, z] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(x, z);
  return [-z / length, x / length];
}

const bendAt = (from: Flat, to: Flat): number => (1 + from[0] * to[0] + from[1] * to[1]) / 2;

export function ribbon(a: Carver, path: readonly Flat[], width: number, skin: Skin): void {
  const last = path.length - 1;
  const corner = path.findIndex((point, i) => i > 0 && i < last && bendAt(across(path[i - 1]!, point), across(point, path[i + 1]!)) < SHARPEST);
  if (corner > 0) {
    ribbon(a, path.slice(0, corner + 1), width, skin);
    ribbon(a, path.slice(corner), width, skin);
    return;
  }
  const isLoop = path[0]![0] === path[last]![0] && path[0]![1] === path[last]![1];
  const edges = path.map((point, i): readonly [Flat, Flat] => {
    const before = i > 0 ? path[i - 1]! : isLoop ? path[last - 1]! : null;
    const after = i < last ? path[i + 1]! : isLoop ? path[1]! : null;
    const from = before ? across(before, point) : across(point, after!);
    const to = after ? across(point, after) : from;
    const share = Math.max(SHARPEST, bendAt(from, to));
    const [x, z] = [((from[0] + to[0]) / 4 / share) * width, ((from[1] + to[1]) / 4 / share) * width];
    return [[point[0] - x, point[1] - z], [point[0] + x, point[1] + z]];
  });
  const row = (side: 0 | 1) => edges.map((edge): Vec => [edge[side][0], 0, edge[side][1]]);
  a.sheet([row(0), row(1)], FACES_FRONT, () => skin);
}

export function inscribe(a: Carver, text: string, size: number, at: Vec, skin: Skin, width: number, turn: Vec = [0, 0, 0]): void {
  const total = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
  a.at(at, turn, () => {
    let from = -total / 2;
    for (const letter of text) {
      if (letter !== " ") for (const stroke of STROKES[letter]!) ribbon(a, stroke.map(([x, z]): Flat => [(from + x) * size, (z - 0.5) * size]), width, skin);
      from += advanceOf(letter);
    }
  });
}

export function panelled(a: Carver, width: number, height: number, openings: readonly Opening[], depth: number, frame: (up: number) => Skin, floor: (opening: number) => Skin): void {
  const edgesOf = (from: number, to: number, spans: readonly (readonly [number, number])[]) => [...new Set([from, ...spans.flat(), to].map((edge) => Math.round(edge * 1000) / 1000))].sort((p, q) => p - q);
  const columns = edgesOf(-width / 2, width / 2, openings.map(({ x, w }) => [x - w / 2, x + w / 2]));
  const levels = edgesOf(0, height, openings.map(({ z, h }) => [z - h / 2, z + h / 2]));
  const isOpen = (x: number, z: number) => openings.some((hole) => Math.abs(hole.x - x) < hole.w / 2 && Math.abs(hole.z - z) < hole.h / 2);
  a.sheet(levels.map((z) => columns.map((x): Vec => [x, 0, z])), FACES_FRONT, (row, column) => {
    const [x, z] = [(columns[column]! + columns[column + 1]!) / 2, (levels[row]! + levels[row + 1]!) / 2];
    return isOpen(x, z) ? null : frame(z / height);
  });
  for (const [i, { x, z, w, h }] of openings.entries()) {
    const ring = (inset: number, y: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([sx, sz]): Vec => [x + sx * (w / 2 - inset), y, z + sz * (h / 2 - inset)]);
    a.sheet([ring(0, 0), ring(depth * 0.6, depth)], [x, 0, z], () => frame(z / height), 100);
    a.quad(w - depth * 1.2, h - depth * 1.2, [x, depth, z], floor(i).color, { code: floor(i).code });
  }
}
