import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Told } from "../ledger.ts";
import { carries, type Shadow, shadowOf, type Spot, type Tower } from "./shadows.ts";

export const WINDS = "winds ";
const DEGREE = Math.PI / 180;

export const MOON = { high: 38, round: 30, about: [0, -14] as Spot, rests: 18, creeps: 2.2 } as const;

export const ISLES = {
  station: { x0: -7, x1: 7, z0: 2, z1: 14 },
  market: { x0: -6, x1: 6, z0: -22, z1: -10 },
  church: { x0: 14, x1: 26, z0: -24, z1: -12 },
  gate: { x0: -3, x1: 9, z0: -44, z1: -34 },
} as const satisfies Readonly<Record<string, Quad>>;
export type Isle = keyof typeof ISLES;

export const TOWERS = {
  clock: { at: [0, 3.4], round: 0.65, high: 20 },
  chimney: { at: [4.6, -16], round: 0.65, high: 10 },
  steeple: { at: [15.4, -22.6], round: 0.7, high: 18 },
} as const satisfies Readonly<Record<string, Tower>>;

interface Winch {
  readonly at: Spot;
  readonly winds: number;
  readonly isWorn: boolean;
}

export const WINCHES = {
  station: { at: [-4, 5], winds: 116, isWorn: false },
  market: { at: [-3.5, -13], winds: 200, isWorn: false },
  church: { at: [18, -14], winds: 60, isWorn: true },
} as const satisfies Partial<Record<Isle, Winch>>;
export type WinchName = keyof typeof WINCHES;

export function moonAt(wound: number): Vec {
  const angle = wound * DEGREE;
  return [MOON.about[0] + Math.cos(angle) * MOON.round, MOON.high, MOON.about[1] + Math.sin(angle) * MOON.round];
}

export const creep = (wound: number, seconds: number): number => Math.max(MOON.rests, wound - MOON.creeps * seconds);

export const isleAt = ([x, z]: Spot): Isle | null =>
  (Object.keys(ISLES) as Isle[]).find((name) => x >= ISLES[name].x0 && x <= ISLES[name].x1 && z >= ISLES[name].z0 && z <= ISLES[name].z1) ?? null;

export const NOTCH = 14;
const SLACK = 3;

export const isSpent = (winch: WinchName, wound: number): boolean => wound > WINCHES[winch].winds - SLACK;

export function turned(winch: WinchName, wound: number): number {
  if (!isSpent(winch, wound)) return Math.min(WINCHES[winch].winds, wound + NOTCH);
  return WINCHES[winch].isWorn ? MOON.rests : wound;
}

const winchIn = (what: string): WinchName | undefined => (Object.keys(WINCHES) as WinchName[]).find((winch) => what === `${WINDS}${winch}`);

export function readMoon(deeds: readonly Told[], clock: number): number {
  let [wound, at]: [number, number] = [MOON.rests, 0];
  for (const deed of deeds) {
    const winch = winchIn(deed.what);
    if (!winch) continue;
    const since = Math.max(0, deed.at / 1000 - at);
    [wound, at] = [turned(winch, creep(wound, since)), at + since];
  }
  return creep(wound, Math.max(0, clock - at));
}

export const shadowsUnder = (wound: number): readonly Shadow[] => Object.values(TOWERS).map((tower) => shadowOf(tower, moonAt(wound)));

export const holds = (spot: Spot, shadows: readonly Shadow[]): boolean => isleAt(spot) !== null || shadows.some((shadow) => carries(shadow, spot));
