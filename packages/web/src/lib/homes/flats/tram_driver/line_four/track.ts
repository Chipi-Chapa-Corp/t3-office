import { Railway } from "../../../railway.ts";

const BEND = 14;
const [NORTH, SOUTH, FAR_SOUTH, WEST, EAST] = [-60, 20, 90, 0, 90];

const RAILS = {
  loop: { line: new Railway([[WEST, SOUTH], [WEST, NORTH], [EAST, NORTH], [EAST, SOUTH]], 0, BEND), ahead: 0 },
  branch: { line: new Railway([[WEST, FAR_SOUTH], [WEST, NORTH], [EAST, NORTH], [EAST, FAR_SOUTH]], 0, BEND), ahead: FAR_SOUTH - SOUTH },
} as const;

export type Track = keyof typeof RAILS;
export const TRACKS = Object.keys(RAILS) as Track[];

export const STOPS = {
  depot: { track: "loop", at: 24 },
  home: { track: "loop", at: 116 },
  sorry: { track: "loop", at: 200 },
  someone: { track: "branch", at: 335 },
} as const satisfies Readonly<Record<string, { readonly track: Track; readonly at: number }>>;
export type Stop = keyof typeof STOPS;
export const STOP_NAMES = Object.keys(STOPS) as Stop[];

const quarter = (Math.PI / 2) * BEND;
export const POINTS = SOUTH - NORTH - 2 * BEND + quarter + (EAST - WEST) - 2 * BEND + quarter + SOUTH - NORTH - 2 * BEND;

export function lengthOf(track: Track): number {
  return RAILS[track].line.length;
}

export function spotOn(track: Track, along: number): { readonly x: number; readonly z: number; readonly turn: number } {
  const { line, ahead } = RAILS[track];
  return line.at(along + ahead);
}

export function isOnTheWay(stop: Stop, track: Track): boolean {
  return STOPS[stop].at < POINTS || STOPS[stop].track === track;
}
