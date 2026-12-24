import type { Placement, Quad } from "../../world/plan.ts";
import type { Doorway } from "../flat.ts";
import type { Shell } from "../rooms.ts";

export interface Bounds {
  readonly low: readonly [number, number, number];
  readonly high: readonly [number, number, number];
}

type Corner = readonly [x: number, z: number];

export interface Footprint {
  readonly asset: string;
  readonly corners: readonly Corner[];
}

const ON_THE_FLOOR = 0.05;
const STEPPED_ON = 0.06;
const OVERHEAD = 1.7;
const STEP = 0.05;
const BODY = 0.2;

export function footprintsOf(placements: readonly Placement[], boundsOf: (asset: string) => Bounds): Footprint[] {
  return placements.flatMap(({ asset, x, y, z, rotY, scale }) => {
    const { low, high } = boundsOf(asset);
    const [sx, sy, sz] = typeof scale === "number" ? [scale, scale, scale] : scale;
    if (y > ON_THE_FLOOR || high[1] * sy < STEPPED_ON || low[1] * sy > OVERHEAD) return [];
    const [cos, sin] = [Math.cos(rotY), Math.sin(rotY)];
    const at = (across: number, out: number): Corner => [x + across * sx * cos + out * sz * sin, z - across * sx * sin + out * sz * cos];
    return [{ asset, corners: [at(low[0], low[2]), at(high[0], low[2]), at(high[0], high[2]), at(low[0], high[2])] }];
  });
}

export function depthOf(a: Footprint, b: Footprint): number {
  let least = Infinity;
  for (const { corners } of [a, b]) {
    for (let i = 0; i < 2; i += 1) {
      const [from, to] = [corners[i]!, corners[i + 1]!];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const [nx, nz] = [(to[1] - from[1]) / length, (from[0] - to[0]) / length];
      const [ofA, ofB] = [a, b].map((shape) => shape.corners.map(([x, z]) => x * nx + z * nz));
      least = Math.min(least, Math.min(Math.max(...ofA!), Math.max(...ofB!)) - Math.max(Math.min(...ofA!), Math.min(...ofB!)));
    }
  }
  return least;
}

function distanceTo({ corners }: Footprint, x: number, z: number): number {
  let isInside = true;
  let nearest = Infinity;
  for (let i = 0; i < 4; i += 1) {
    const [a, b] = [corners[i]!, corners[(i + 1) % 4]!];
    const [ex, ez, px, pz] = [b[0] - a[0], b[1] - a[1], x - a[0], z - a[1]];
    if (ex * pz - ez * px < 0 !== isClockwise(corners)) isInside = false;
    const share = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez)));
    nearest = Math.min(nearest, Math.hypot(px - ex * share, pz - ez * share));
  }
  return isInside ? 0 : nearest;
}

function isClockwise([a, b, c]: readonly Corner[]): boolean {
  return (b![0] - a![0]) * (c![1] - b![1]) - (b![1] - a![1]) * (c![0] - b![0]) < 0;
}

function passageOf({ x, z, turn, w }: Doorway): Quad {
  const [across, out] = [w / 2 - BODY, 0.35];
  const isAlongX = Math.abs(Math.cos(turn)) > 0.5;
  return isAlongX ? { x0: x - across, x1: x + across, z0: z - out, z1: z + out } : { x0: x - out, x1: x + out, z0: z - across, z1: z + across };
}

const inside = ({ x0, x1, z0, z1 }: Quad, x: number, z: number, pad: number) => x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad;

export function walkFrom([x, z]: Corner, { rooms, doors }: Shell, furniture: readonly Footprint[]): (at: Corner, within: number) => boolean {
  const passages = doors.map(passageOf);
  const isFree = (px: number, pz: number) => (rooms.some((room) => inside(room, px, pz, BODY)) || passages.some((passage) => inside(passage, px, pz, 0))) && furniture.every((piece) => distanceTo(piece, px, pz) > BODY);
  const keyOf = (i: number, k: number) => `${i}:${k}`;
  const reached = new Map<string, Corner>([[keyOf(0, 0), [x, z]]]);
  const queue: Corner[] = [[0, 0]];
  for (const [i, k] of queue) {
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = keyOf(i + di, k + dk);
      const spot: Corner = [x + (i + di) * STEP, z + (k + dk) * STEP];
      if (reached.has(key) || !isFree(...spot)) continue;
      reached.set(key, spot);
      queue.push([i + di, k + dk]);
    }
  }
  return ([px, pz], within) => [...reached.values()].some(([rx, rz]) => Math.hypot(rx - px, rz - pz) < within);
}
