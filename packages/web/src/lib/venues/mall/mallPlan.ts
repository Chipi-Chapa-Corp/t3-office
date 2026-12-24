import type { Quad } from "../../world/plan.ts";

export const MALL = { w: 40, d: 30, wall: 0.3, slab: 0.4, storey: 4, storeys: 3 } as const;
export const DECK = MALL.storey * MALL.storeys;
export const RAILING = 1.1;
export const VAULT = { spring: DECK + 0.9, ridge: 17, rib: 3.25 } as const;

export type Level = 0 | 1 | 2;
export const LEVELS = [0, 1, 2] as const;

const half = MALL.w / 2 - MALL.wall;
const front = -MALL.wall;
const back = -MALL.d + MALL.wall;
export const INSIDE: Quad = { x0: -half, x1: half, z0: back, z1: front };
export const WELL: Quad = { x0: -6.5, x1: 6.5, z0: -23, z1: -3.4 };
export const HALL: Quad = { x0: -10, x1: 10, z0: -25.5, z1: front };
export const STAIRWELL: Quad = { x0: -half, x1: -12.7, z0: back, z1: -26 };
export const ENTRANCE = { x0: -4, x1: 4, h: 3.2 } as const;
export const SIDE_DOOR = { z0: -17, z1: -14, h: 2.8 } as const;
export const SIDE_PASSAGE: Quad = { x0: -half, x1: HALL.x0, z0: -17.6, z1: -13.4 };
export const BACK_PASSAGE: Quad = { x0: -12.7, x1: HALL.x0, z0: back, z1: -26 };

export const LIFT = { car: { x0: -1.1, x1: 1.1, z0: -22.3, z1: -20.1 }, height: 2.5, stops: [0, 1, 2, 3] } as const;
export const LIFT_BRIDGE: Quad = { x0: -1.5, x1: 1.5, z0: WELL.z0, z1: LIFT.car.z0 - 0.04 };
export const BRIDGE: Quad = { x0: WELL.x0, x1: WELL.x1, z0: -11.6, z1: -9 };
export const LANDING: Quad = { x0: WELL.x0, x1: -3.5, z0: -13, z1: BRIDGE.z1 };

export const ESCALATOR = { width: 1.4, tread: 0.8, slope: Math.PI / 6, flat: 1.55, speed: 0.5, step: 0.4 } as const;
const CLIMB = MALL.storey / Math.tan(ESCALATOR.slope);
export const ESCALATOR_RUN = CLIMB + ESCALATOR.flat * 2;

export interface Escalator {
  readonly from: Level;
  readonly x: number;
  readonly foot: number;
  readonly heading: 1 | -1;
  readonly goesUp: boolean;
}

export const ESCALATORS: readonly Escalator[] = [
  { from: 0, x: 5.74, foot: WELL.z0 + ESCALATOR_RUN, heading: -1, goesUp: true },
  { from: 0, x: 4.3, foot: WELL.z0 + ESCALATOR_RUN, heading: -1, goesUp: false },
  { from: 1, x: -5.74, foot: WELL.z0, heading: 1, goesUp: true },
  { from: 1, x: -4.3, foot: WELL.z0, heading: 1, goesUp: false },
];

export function climbAlong(along: number): number {
  return Math.min(MALL.storey, Math.max(0, (along - ESCALATOR.flat) * Math.tan(ESCALATOR.slope)));
}

export function footprintOf({ x, foot, heading }: Escalator): Quad {
  const end = foot + heading * ESCALATOR_RUN;
  return { x0: x - ESCALATOR.width / 2, x1: x + ESCALATOR.width / 2, z0: Math.min(foot, end), z1: Math.max(foot, end) };
}

export type Builder = "mall" | "food" | "services" | "micro-items" | "wardrobe" | "leisure";

export interface Unit {
  readonly name: string;
  readonly level: Level;
  readonly quad: Quad;
  readonly opens: "left" | "right" | "front";
  readonly builder: Builder;
  readonly does: string;
}

const LEFT = { x0: -half, x1: HALL.x0 } as const;
const RIGHT = { x0: HALL.x1, x1: half } as const;

export const UNITS: readonly Unit[] = [
  { name: "STRIDE", level: 0, quad: { ...RIGHT, z0: -12, z1: front }, opens: "left", builder: "mall", does: "sneakers: your footprints change" },
  { name: "SEVEN NOTES", level: 0, quad: { ...RIGHT, z0: -20.5, z1: -12 }, opens: "left", builder: "mall", does: "scents: blend one, wear its trail" },
  { name: "FLOWERS", level: 0, quad: { ...RIGHT, z0: back, z1: -20.5 }, opens: "left", builder: "micro-items", does: "guest" },
  { name: "ECHO", level: 0, quad: { ...LEFT, z0: -13.4, z1: front }, opens: "right", builder: "mall", does: "screens: every one shows you" },
  { name: "BOOKS", level: 0, quad: { ...LEFT, z0: -26, z1: -17.6 }, opens: "right", builder: "micro-items", does: "guest" },
  { name: "OH", level: 1, quad: { ...RIGHT, z0: -12, z1: front }, opens: "left", builder: "mall", does: "gadgets: massage chair, wall of buttons" },
  { name: "CLOTHES", level: 1, quad: { ...RIGHT, z0: back, z1: -12 }, opens: "left", builder: "wardrobe", does: "guest" },
  { name: "PHOTO", level: 1, quad: { ...LEFT, z0: -11, z1: front }, opens: "right", builder: "services", does: "guest: photo studio" },
  { name: "TOYS", level: 1, quad: { ...LEFT, z0: -26, z1: -11 }, opens: "right", builder: "micro-items", does: "guest" },
  { name: "FOOD COURT", level: 2, quad: { ...RIGHT, z0: back, z1: front }, opens: "left", builder: "food", does: "3 kitchens, one long table" },
  { name: "ARCADE", level: 2, quad: { ...LEFT, z0: -26, z1: front }, opens: "right", builder: "leisure", does: "guest" },
  { name: "BALL WORKSHOP", level: 2, quad: { x0: HALL.x0, x1: HALL.x1, z0: back, z1: HALL.z0 }, opens: "front", builder: "mall", does: "pick a ball: glass, steel, wood" },
];

const CUTS: Readonly<Record<Level, readonly Quad[]>> = { 0: [WELL], 1: [LIFT_BRIDGE], 2: [BRIDGE, LANDING, LIFT_BRIDGE] };

function carveOut(whole: Quad, cuts: readonly Quad[]): Quad[] {
  const xs = [...new Set([whole.x0, whole.x1, ...cuts.flatMap(({ x0, x1 }) => [x0, x1])])].sort((a, b) => a - b);
  return xs.slice(1).flatMap((x1, i) => {
    const x0 = xs[i]!;
    const pieces: Quad[] = [];
    let from = whole.z0;
    for (const cut of cuts.filter((other) => other.x0 < x1 && other.x1 > x0).sort((a, b) => a.z0 - b.z0)) {
      if (cut.z0 > from) pieces.push({ x0, x1, z0: from, z1: cut.z0 });
      from = Math.max(from, cut.z1);
    }
    if (from < whole.z1) pieces.push({ x0, x1, z0: from, z1: whole.z1 });
    return pieces;
  });
}

export function holesAt(level: Level | 3): readonly Quad[] {
  return level === 3 ? carveOut({ ...WELL, z1: 0 }, [LIFT_BRIDGE]) : carveOut(WELL, CUTS[level]);
}

export function floorsAt(level: Level | 3): readonly Quad[] {
  const holes = [...holesAt(level), ...(level === 0 ? [] : [STAIRWELL])];
  const zs = [...new Set([INSIDE.z0, INSIDE.z1, ...holes.flatMap(({ z0, z1 }) => [z0, Math.min(z1, INSIDE.z1)])])].sort((a, b) => a - b);
  return zs.slice(1).flatMap((z1, i) => {
    const z0 = zs[i]!;
    const row = holes.filter((hole) => hole.z0 < z1 && hole.z1 > z0).sort((a, b) => a.x0 - b.x0);
    const pieces: Quad[] = [];
    let from = INSIDE.x0;
    for (const { x0, x1 } of row) {
      if (x0 > from) pieces.push({ x0: from, x1: x0, z0, z1 });
      from = x1;
    }
    if (from < INSIDE.x1) pieces.push({ x0: from, x1: INSIDE.x1, z0, z1 });
    return pieces;
  });
}
