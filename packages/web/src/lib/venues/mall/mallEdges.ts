import type { Quad } from "../../world/plan.ts";
import { BRIDGE, holesAt, LANDING, type Level, LIFT_BRIDGE, WELL } from "./mallPlan.ts";

export const COLUMN = 0.2;
export const COLUMNS = [WELL.x0 - 0.55, WELL.x1 + 0.55].flatMap((x) => [-0.9, -8.4, -15.5, -22.6].map((z) => [x, z] as const));

export interface Edge {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly inward: readonly [number, number];
}

export function edgesOf(holes: readonly Quad[]): Edge[] {
  const xs = [...new Set(holes.flatMap(({ x0, x1 }) => [x0, x1]))].sort((a, b) => a - b);
  const zs = [...new Set(holes.flatMap(({ z0, z1 }) => [z0, z1]))].sort((a, b) => a - b);
  const isOpen = (x: number, z: number) => holes.some((hole) => x > hole.x0 && x < hole.x1 && z > hole.z0 && z < hole.z1);
  const edges: Edge[] = [];
  const grow = (from: Edge["from"], to: Edge["to"], inward: Edge["inward"]) => {
    const last = edges.at(-1);
    if (last && last.to[0] === from[0] && last.to[1] === from[1] && last.inward[0] === inward[0] && last.inward[1] === inward[1]) edges[edges.length - 1] = { ...last, to };
    else edges.push({ from, to, inward });
  };
  for (const side of [-1, 1] as const) {
    for (const x of xs) for (let i = 1; i < zs.length; i += 1) {
      const z = (zs[i - 1]! + zs[i]!) / 2;
      if (isOpen(x + side * 0.01, z) && !isOpen(x - side * 0.01, z)) grow([x, zs[i - 1]!], [x, zs[i]!], [side, 0]);
    }
    for (const z of zs) for (let i = 1; i < xs.length; i += 1) {
      const x = (xs[i - 1]! + xs[i]!) / 2;
      if (isOpen(x, z + side * 0.01) && !isOpen(x, z - side * 0.01)) grow([xs[i - 1]!, z], [xs[i]!, z], [0, side]);
    }
  }
  return edges;
}

export interface Run {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
}

const GATES: Readonly<Record<Level | 3, readonly Quad[]>> = {
  0: [],
  1: [{ x0: 3.6, x1: 6.44, z0: -23.2, z1: -22.8 }, { x0: -6.44, x1: -3.6, z0: -23.2, z1: -22.8 }, { x0: -1.1, x1: 1.1, z0: LIFT_BRIDGE.z1 - 0.2, z1: LIFT_BRIDGE.z1 + 0.2 }],
  2: [{ x0: -0.34, x1: 0.34, z0: BRIDGE.z0 - 0.2, z1: BRIDGE.z0 + 0.2 }, { x0: -6.44, x1: -3.6, z0: LANDING.z0 - 0.2, z1: LANDING.z0 + 0.2 }, { x0: -1.1, x1: 1.1, z0: LIFT_BRIDGE.z1 - 0.2, z1: LIFT_BRIDGE.z1 + 0.2 }],
  3: [],
};

export function railsAt(level: Level): Run[] {
  return edgesOf(holesAt(level)).flatMap(({ from, to }) => {
    const alongX = from[1] === to[1];
    const gates = GATES[level].filter((gate) => (alongX ? from[1] > gate.z0 && from[1] < gate.z1 : from[0] > gate.x0 && from[0] < gate.x1));
    const [start, end] = alongX ? [from[0], to[0]] : [from[1], to[1]];
    const cuts = gates.map((gate) => (alongX ? [gate.x0, gate.x1] : [gate.z0, gate.z1])).sort((a, b) => a[0]! - b[0]!);
    const runs: Run[] = [];
    let at = start;
    const point = (v: number): readonly [number, number] => (alongX ? [v, from[1]] : [from[0], v]);
    for (const [low, high] of cuts) {
      if (low! < start || high! > end) continue;
      if (low! - at > 0.1) runs.push({ from: point(at), to: point(low!) });
      at = high!;
    }
    if (end - at > 0.1) runs.push({ from: point(at), to: point(end) });
    return runs;
  });
}

export interface Trough {
  readonly x: number;
  readonly z: number;
  readonly isAlongX: boolean;
}

export function troughsAt(level: Level): Trough[] {
  return railsAt(level).flatMap(({ from, to }) => {
    const isAlongX = from[1] === to[1];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (long < 6) return [];
    const hole = holesAt(level).some(({ x0, x1, z0, z1 }) => {
      const [x, z] = isAlongX ? [(from[0] + to[0]) / 2, from[1] + 0.05] : [from[0] + 0.05, (from[1] + to[1]) / 2];
      return x > x0 && x < x1 && z > z0 && z < z1;
    });
    const out = hole ? 0.24 : -0.24;
    const count = Math.floor(long / 2.6);
    return Array.from({ length: count }, (_, i): Trough => {
      const share = (i + 0.5) / count;
      return { x: from[0] + (to[0] - from[0]) * share + (isAlongX ? 0 : out), z: from[1] + (to[1] - from[1]) * share + (isAlongX ? out : 0), isAlongX };
    });
  });
}
