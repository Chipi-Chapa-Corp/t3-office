import type { Vec } from "../../world/sculptor.ts";
import type { Room } from "../venue.ts";

const DEGREE = Math.PI / 180;

export const RING = { out: -3.65, outer: 1.28, inner: 0.8, top: 0.96, along: 1.04, segments: 12 } as const;
export const JARS = { from: 62 * DEGREE, step: 29.5 * DEGREE } as const;
export const MORTAR = { angle: -24 * DEGREE, rim: 0.21, up: 0.24 } as const;
export const FLASK = { angle: 24 * DEGREE, foot: 0.07, tall: 0.24, radius: 0.1 } as const;
export const KETTLE = { up: 2.02, radius: 0.26 } as const;
export const COIL = { turns: 3, radius: 0.18, tube: 0.065, starts: 0.2, from: 2.16, to: RING.top + 0.5 } as const;
export const WALL = { columns: 12, rows: 7, pitch: 0.2, up: 1, out: 0.1, w: 2.6 } as const;
export const CORNICE = { across: 0.2, up: WALL.up + WALL.rows * WALL.pitch + 0.36 } as const;
export const CHEST = { w: 1.3, d: 0.42, h: 0.86 } as const;
export const SHELF = { w: 0.94, d: 0.3, rows: [0.42, 0.86, 1.3, 1.74], jars: 4 } as const;
export const BENCH = { w: 1.2, up: 0.46 } as const;

export const besideTheDoor = (doorX: number): 1 | -1 => (doorX < 0 ? 1 : -1);

export function tableAt({ halfWidth, front, doorX }: Room): Vec {
  return [besideTheDoor(doorX) * (halfWidth - 0.73), 0, front - 0.34];
}

export function onCounter(angle: number, up: number = RING.top, reach: number = RING.along): Vec {
  return [Math.sin(angle) * reach, up, RING.out + Math.cos(angle) * reach];
}

export function phialSpot(i: number, { back }: Room): Vec {
  const [column, row] = [i % WALL.columns, Math.floor(i / WALL.columns)];
  return [(column - (WALL.columns - 1) / 2) * WALL.pitch, WALL.up + (WALL.rows - 1 - row) * WALL.pitch, back + WALL.out];
}

const AXIS = RING.along - COIL.radius;
const LEAN = Math.asin(COIL.radius / AXIS);
const STRAIGHT = Math.sqrt(AXIS ** 2 - COIL.radius ** 2);
const AHEAD = [Math.sin(FLASK.angle - LEAN), Math.cos(FLASK.angle - LEAN)] as const;
const ROUND = (COIL.turns + 0.25) * Math.PI * 2 + LEAN;

export const STRAIGHT_SHARE = (STRAIGHT - COIL.starts) / (STRAIGHT - COIL.starts + ROUND * COIL.radius);

export function coilAt(share: number): Vec {
  const [across, out] = AHEAD;
  if (share < STRAIGHT_SHARE) {
    const along = COIL.starts + (share / STRAIGHT_SHARE) * (STRAIGHT - COIL.starts);
    return [across * along, COIL.from, RING.out + out * along];
  }
  const down = (share - STRAIGHT_SHARE) / (1 - STRAIGHT_SHARE);
  const [aside, forth] = [-Math.cos(down * ROUND) * COIL.radius, Math.sin(down * ROUND) * COIL.radius];
  return [
    Math.sin(FLASK.angle) * AXIS + out * aside + across * forth,
    COIL.from + (COIL.to - COIL.from) * down,
    RING.out + Math.cos(FLASK.angle) * AXIS - across * aside + out * forth,
  ];
}
