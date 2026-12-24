import type { Vec } from "../../world/sculptor.ts";
import type { Room } from "../venue.ts";

const DEGREE = Math.PI / 180;

export const RING = { out: -3.65, outer: 1.28, inner: 0.8, top: 0.96, along: 1.04, segments: 12 } as const;
export const JARS = { from: 62 * DEGREE, step: 29.5 * DEGREE } as const;
export const MORTAR = { angle: -24 * DEGREE, rim: 0.21, up: 0.24 } as const;
export const FLASK = { angle: 24 * DEGREE, foot: 0.07, tall: 0.24, radius: 0.1 } as const;
export const KETTLE = { up: 2.02, radius: 0.26 } as const;
export const COIL = { turns: 3.5, radius: 0.1, from: 2.16, to: RING.top + 0.5 } as const;
export const WALL = { columns: 12, rows: 7, pitch: 0.2, up: 1, out: 0.1, w: 2.6 } as const;
export const CHEST = { w: 1.3, d: 0.42, h: 0.86 } as const;
export const SHELF = { w: 0.94, d: 0.3, rows: [0.42, 0.86, 1.3, 1.74], jars: 4 } as const;
export const BENCH = { w: 1.2, up: 0.46 } as const;

export function onCounter(angle: number, up: number = RING.top, reach: number = RING.along): Vec {
  return [Math.sin(angle) * reach, up, RING.out + Math.cos(angle) * reach];
}

export function phialSpot(i: number, { back }: Room): Vec {
  const [column, row] = [i % WALL.columns, Math.floor(i / WALL.columns)];
  return [(column - (WALL.columns - 1) / 2) * WALL.pitch, WALL.up + (WALL.rows - 1 - row) * WALL.pitch, back + WALL.out];
}

export function coilAt(share: number): Vec {
  const [x, , out] = onCounter(FLASK.angle);
  const [reach, across] = [0.3, Math.hypot(x, out - RING.out)];
  if (share < reach) {
    const along = 0.2 + (share / reach) * (across + COIL.radius - 0.2);
    return [Math.sin(FLASK.angle) * along, COIL.from + Math.sin((share / reach) * Math.PI) * 0.05, RING.out + Math.cos(FLASK.angle) * along];
  }
  const down = (share - reach) / (1 - reach);
  const angle = FLASK.angle + down * COIL.turns * Math.PI * 2;
  const radius = COIL.radius * Math.min(1, (1 - down) * 8);
  return [x + Math.sin(angle) * radius, COIL.from + (COIL.to - COIL.from) * down, out + Math.cos(angle) * radius];
}
