import { Carver } from "../../world/carver.ts";
import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { IRON, LIT, OAK } from "../../world/shopJoinery.ts";
import { BRIDGE, DECK, ENTRANCE, type Level, holesAt, LANDING, LEVELS, LIFT_BRIDGE, MALL, RAILING, VAULT, WELL } from "./mallPlan.ts";

const NAVY = 0x2b3a57;
const CREAM = 0xf1e6d0;
const WARM = 0xffd9a0;
const SAGE = 0x8fa58c;
const COLUMN = 0.2;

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

function slab(a: Carver, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], [y0, y1]: readonly [number, number], color: number, bevel = 0, finish = {}): void {
  a.box([Math.abs(x1 - x0), Math.abs(z1 - z0), Math.abs(y1 - y0)], [(x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2], color, bevel, finish);
}

function band(a: Carver, { from, to, inward }: Edge, out: readonly [number, number], up: readonly [number, number], color: number, bevel = 0, finish = {}): void {
  const reach = (side: 0 | 1): readonly [number, number] => (inward[side] === 0 ? [from[side], to[side]] : [from[side] + inward[side] * out[0], from[side] + inward[side] * out[1]]);
  slab(a, reach(0), reach(1), up, color, bevel, finish);
}

function trimEdges(a: Carver, level: Level | 3): void {
  const y = level * MALL.storey;
  for (const edge of edgesOf(holesAt(level))) {
    if (level === 3 && edge.inward[1] === -1) continue;
    band(a, edge, [-0.02, 0.05], [y - MALL.slab - 0.03, y + 0.03], CREAM);
    band(a, edge, [0.04, 0.075], [y - 0.13, y - 0.02], OAK);
    band(a, edge, [-0.1, 0.035], [y - MALL.slab - 0.075, y - MALL.slab - 0.03], WARM, 0, LIT);
  }
}

function railing(a: Carver, level: Level): void {
  const y = level * MALL.storey;
  for (const { from, to } of railsAt(level)) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const spot = (at: number, up: number): Vec => [from[0] + ((to[0] - from[0]) * at) / long, -(from[1] + ((to[1] - from[1]) * at) / long), y + up];
    const posts = Math.max(1, Math.round(long / 1.3));
    for (let i = 0; i <= posts; i += 1) {
      const at = 0.03 + (i / posts) * (long - 0.06);
      a.box([0.045, 0.045, RAILING - 0.04], spot(at, (RAILING - 0.04) / 2 + 0.02), NAVY);
    }
    a.tube([spot(0, RAILING), spot(long, RAILING)], 0.04, OAK, 6);
    a.tube([spot(0, 0.09), spot(long, 0.09)], 0.016, NAVY, 5);
  }
}

const COLUMNS = [WELL.x0 - 0.55, WELL.x1 + 0.55].flatMap((x) => [-0.9, -8.4, -15.5, -22.6].map((z) => [x, z] as const));

function columns(a: Carver, level: Level): void {
  const [y, top] = [level * MALL.storey, (level + 1) * MALL.storey - MALL.slab];
  for (const [x, z] of COLUMNS) {
    a.lathe([[COLUMN, 0.16], [COLUMN, top - y - 0.24]], [x, -z, y], CREAM, 12, { smooth: 60, isOpen: true });
    a.lathe([[COLUMN, 0], [COLUMN + 0.06, 0.1], [COLUMN + 0.22, 0.2], [COLUMN + 0.24, 0.24]], [x, -z, top - 0.24], CREAM, 12, { smooth: 60, isOpen: true });
    a.lathe([[COLUMN + 0.05, 0], [COLUMN + 0.05, 0.14], [COLUMN, 0.17]], [x, -z, y], NAVY, 12, { smooth: 60, isOpen: true });
    a.lathe([[COLUMN + 0.018, 0], [COLUMN + 0.018, 0.035]], [x, -z, top - 0.32], 0xc9a053, 12, { smooth: 60, isOpen: true });
  }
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

function troughs(a: Carver, level: Level): void {
  for (const { x, z, isAlongX } of troughsAt(level)) {
    const y = level * MALL.storey;
    a.box(isAlongX ? [2.1, 0.34, 0.3] : [0.34, 2.1, 0.3], [x, -z, y + 0.12], SAGE);
    a.box(isAlongX ? [1.98, 0.24, 0.01] : [0.24, 1.98, 0.01], [x, -z, y + 0.272], 0x4a3728);
  }
}

function vault(a: Carver): void {
  const [half, rise] = [WELL.x1, VAULT.ridge - VAULT.spring];
  const arch = (share: number, inset = 0): readonly [number, number] => [-Math.cos(share * Math.PI) * (half - inset), VAULT.spring + Math.sin(share * Math.PI) * (rise - inset)];
  const [from, to] = [0.05, 23];
  const ribs = Math.round((to - from) / VAULT.rib);
  for (let i = 0; i <= ribs; i += 1) {
    const y = from + ((to - from) * i) / ribs;
    const rows = [0, 0.25].map((inset) => [-0.06, 0.06].map((wide) => Array.from({ length: 15 }, (_, k): Vec => {
      const [x, z] = arch(k / 14, inset);
      return [x, y + wide, z];
    })));
    const [outer, inner] = rows as [Vec[][], Vec[][]];
    a.sheet([outer[0]!, inner[0]!, inner[1]!, outer[1]!], [0, y, VAULT.ridge + 9], () => ({ color: CREAM }));
  }
  for (let k = 0; k <= 12; k += 1) {
    const [x, z] = arch(k / 12, 0.05);
    a.tube([[x, from, z], [x, to, z]], k === 0 || k === 12 ? 0.07 : 0.025, k === 0 || k === 12 ? NAVY : CREAM, 5);
  }
  for (const side of [-1, 1]) {
    a.box([0.16, to - from, 0.9], [side * half, (from + to) / 2, DECK + 0.45], CREAM, 0.01);
    a.box([0.05, to - from - 0.4, 0.06], [side * (half - 0.1), (from + to) / 2, DECK + 0.72], WARM, 0, LIT);
  }
}

function gable(a: Carver, y: number, base: number, columnsAt: readonly number[]): void {
  const [half, rise] = [WELL.x1, VAULT.ridge - VAULT.spring];
  for (const x of columnsAt) {
    const top = VAULT.spring + rise * Math.sqrt(1 - (x / half) ** 2) - 0.1;
    a.box([0.09, 0.14, top - base], [x, y, (top + base) / 2], NAVY, 0.01);
  }
  for (const up of [DECK, DECK + 2.45, VAULT.spring + 1.8]) {
    if (up < base) continue;
    const wide = up <= VAULT.spring ? half : half * Math.sqrt(1 - ((up - VAULT.spring) / rise) ** 2);
    a.box([wide * 2, 0.1, 0.09], [0, y, up], NAVY, 0.01);
  }
}

function streetFront(a: Carver): void {
  const y = 0.12;
  gable(a, y, ENTRANCE.h, [-6.4, -3.25, 0, 3.25, 6.4]);
  for (const level of LEVELS.slice(1)) a.box([13, 0.12, 0.5], [0, y, level * MALL.storey - 0.2], CREAM, 0.02);
  a.box([13, 0.16, 0.22], [0, y, ENTRANCE.h + 0.1], NAVY, 0.02);
  for (const x of [ENTRANCE.x0, ENTRANCE.x1]) a.box([0.14, 0.3, ENTRANCE.h], [x, y + 0.05, ENTRANCE.h / 2], NAVY, 0.015);
}

function lamps(a: Carver): void {
  const hang = [[-3.6, -5.4, 9.2, 0.46], [-1.3, -6.9, 10.9, 0.34], [3.1, -5.9, 11.6, 0.4], [-4.6, -11.2, 12.2, 0.3], [4.9, -13.8, 10.6, 0.46], [-4.9, -18.2, 11.3, 0.38], [4.4, -19.4, 12.1, 0.32], [1.2, -10.4, 12.6, 0.26]] as const;
  for (const [x, z, y, r] of hang) {
    const top = VAULT.spring + (VAULT.ridge - VAULT.spring) * Math.sqrt(1 - (x / WELL.x1) ** 2) - 0.1;
    a.tube([[x, -z, y + r], [x, -z, top]], 0.008, IRON, 3);
    a.ball(r, [x, -z, y], 0xffe9c4, r > 0.35 ? 3 : 2, LIT);
    a.ring(r + 0.012, 0.016, [x, -z, y], 0xc9a053, 14, 3);
  }
}

const trimAt = (level: Level) => () => {
  const a = new Carver(3300 + level, 0);
  if (level > 0) {
    trimEdges(a, level);
    railing(a, level);
    troughs(a, level);
  }
  columns(a, level);
  return a;
};

export const TRIM_PROPS: Readonly<Record<string, () => Carver>> = {
  mall_trim_0: trimAt(0),
  mall_trim_1: trimAt(1),
  mall_trim_2: trimAt(2),
  mall_vault: () => {
    const a = new Carver(3310, 0);
    vault(a);
    trimEdges(a, 3);
    gable(a, -WELL.z0 - 0.1, DECK, [-6.4, -3.25, -1.15, 1.15, 3.25, 6.4]);
    streetFront(a);
    lamps(a);
    return a;
  },
};
