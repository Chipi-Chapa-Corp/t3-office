import type { Carver } from "../world/carver.ts";
import { advanceOf, STROKES } from "../world/lettering.ts";
import { GLOW_CODE, type Vec } from "../world/sculptor.ts";

export type Line = readonly (readonly [x: number, z: number])[];

const SHARPEST = 0.55;
const OVERSHOOT = 0.4;

export function ribbon(a: Carver, path: Line, thick: number, color: number, isLit = false): void {
  const line = path.filter(([x, z], i) => i === 0 || Math.hypot(x - path[i - 1]![0], z - path[i - 1]![1]) > 1e-6);
  const ways = line.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = line[i]!;
    const long = Math.hypot(x - fromX, z - fromZ);
    return [(x - fromX) / long, (z - fromZ) / long] as const;
  });
  const last = line.length - 1;
  const edges = line.map(([x, z], i) => {
    const [before, after] = [ways[Math.max(0, i - 1)]!, ways[Math.min(last - 1, i)]!];
    const [alongX, alongZ] = [before[0] + after[0], before[1] + after[1]];
    const long = Math.hypot(alongX, alongZ) || 1;
    const half = thick / 2 / Math.max(SHARPEST, long / 2);
    const beyond = i === 0 ? -OVERSHOOT * thick : i === last ? OVERSHOOT * thick : 0;
    const [middleX, middleZ] = [x + before[0] * beyond, z + before[1] * beyond];
    return [1, -1].map((side): Vec => [middleX - (alongZ / long) * half * side, 0, middleZ + (alongX / long) * half * side]) as [Vec, Vec];
  });
  a.sheet([0, 1].map((side) => edges.map((edge) => edge[side]!)), [0, 9, 0], () => (isLit ? { color, code: GLOW_CODE } : { color }));
}

export function print(a: Carver, text: string, size: number, at: Vec, color: number, turn: Vec, thick: number, { glow = false }: { readonly glow?: boolean } = {}): void {
  const total = [...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22;
  a.at(at, turn, () => {
    let from = -total / 2;
    for (const letter of text) {
      for (const stroke of letter === " " ? [] : STROKES[letter]!) ribbon(a, stroke.map(([x, z]) => [(from + x) * size, (z - 0.5) * size]), thick, color, glow);
      from += advanceOf(letter);
    }
  });
}
