import { flat, type FloorPiece } from "../../../world/floors.ts";
import type { Vec } from "../../../world/sculptor.ts";

const SPACING = 0.15;
const SAME_PASS = 12;

interface Run {
  readonly from: number;
  to: number;
}

export function trace(points: readonly Vec[]): Vec[] {
  return points.slice(1).flatMap((to, i) => {
    const from = points[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / SPACING));
    const at = (share: number): Vec => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share];
    return Array.from({ length: i === points.length - 2 ? steps + 1 : steps }, (_, k) => at(k / steps));
  });
}

function levelBeside(path: readonly Vec[], { from, to }: Run, x: number, z: number): number {
  let [nearest, least] = [from, Infinity];
  for (let i = Math.max(1, from - SAME_PASS); i < Math.min(path.length, to + SAME_PASS); i += 1) {
    const away = Math.hypot(path[i]![0] - x, path[i]![2] - z);
    if (away < least) [nearest, least] = [i, away];
  }
  const [last, here] = [path[nearest - 1]!, path[nearest]!];
  const [across, out] = [here[0] - last[0], here[2] - last[2]];
  const ahead = ((x - here[0]) * across + (z - here[2]) * out) / (across ** 2 + out ** 2);
  return here[1] + (here[1] - last[1]) * Math.max(-1, Math.min(1, ahead));
}

export function pave(path: readonly Vec[], half: number, cell: number): FloorPiece[] {
  const runs = new Map<string, Run[]>();
  const reach = Math.ceil(half / cell) + 1;
  path.forEach(([x, , z], i) => {
    const [column, row] = [Math.floor(x / cell), Math.floor(z / cell)];
    for (let a = column - reach; a <= column + reach; a += 1) {
      for (let b = row - reach; b <= row + reach; b += 1) {
        if (Math.hypot((a + 0.5) * cell - x, (b + 0.5) * cell - z) > half) continue;
        const key = `${a} ${b}`;
        const own = runs.get(key) ?? [];
        const last = own.at(-1);
        if (last && i - last.to < SAME_PASS) last.to = i;
        else runs.set(key, [...own, { from: i, to: i }]);
      }
    }
  });
  return [...runs].flatMap(([key, own]) => {
    const [a, b] = key.split(" ").map(Number) as [number, number];
    const quad = { x0: a * cell, x1: (a + 1) * cell, z0: b * cell, z1: (b + 1) * cell };
    return own.map((run): FloorPiece => {
      const at = (x: number, z: number) => levelBeside(path, run, x, z);
      return { quad, rise: [at(quad.x0, quad.z0), at(quad.x1, quad.z0), at(quad.x0, quad.z1), at(quad.x1, quad.z1)] };
    });
  });
}

export function ring([across, up, out]: Vec, inner: number, outer: number, strip: number): FloorPiece[] {
  const count = Math.floor((outer * 2) / strip);
  return Array.from({ length: count }, (_, i) => (i - count / 2) * strip).flatMap((from) => {
    const to = from + strip;
    const [far, near] = [Math.max(Math.abs(from), Math.abs(to)), from * to < 0 ? 0 : Math.min(Math.abs(from), Math.abs(to))];
    const wide = Math.sqrt(Math.max(0, outer ** 2 - far ** 2));
    const open = Math.sqrt(Math.max(0, inner ** 2 - near ** 2));
    const between = (x0: number, x1: number) => (x1 - x0 > strip ? [flat({ x0: across + x0, x1: across + x1, z0: out + from, z1: out + to }, up)] : []);
    return open > 0 ? [...between(-wide, -open), ...between(open, wide)] : between(-wide, wide);
  });
}
