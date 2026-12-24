import type { Quad } from "../../world/plan.ts";
import type { Vec } from "../../world/sculptor.ts";
import { carries, type Shadow, shadowOf, type Spot, type Tower } from "./shadows.ts";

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
  clock: { at: [0, 2.6], round: 0.65, high: 19 },
  chimney: { at: [5.4, -16], round: 0.65, high: 10 },
  steeple: { at: [15, -23], round: 0.7, high: 18 },
} as const satisfies Readonly<Record<string, Tower>>;

interface Winch {
  readonly at: Spot;
  readonly winds: number;
}

export const WINCHES = { station: { at: [-4, 5], winds: 104 }, market: { at: [-3.5, -13], winds: 200 } } as const satisfies Partial<Record<Isle, Winch>>;

export function moonAt(wound: number): Vec {
  const angle = wound * DEGREE;
  return [MOON.about[0] + Math.cos(angle) * MOON.round, MOON.high, MOON.about[1] + Math.sin(angle) * MOON.round];
}

export const creep = (wound: number, seconds: number): number => Math.max(MOON.rests, wound - MOON.creeps * seconds);

export const isleAt = ([x, z]: Spot): Isle | null =>
  (Object.keys(ISLES) as Isle[]).find((name) => x >= ISLES[name].x0 && x <= ISLES[name].x1 && z >= ISLES[name].z0 && z <= ISLES[name].z1) ?? null;

export const shadowsUnder = (wound: number): readonly Shadow[] => Object.values(TOWERS).map((tower) => shadowOf(tower, moonAt(wound)));

export const holds = (spot: Spot, shadows: readonly Shadow[]): boolean => isleAt(spot) !== null || shadows.some((shadow) => carries(shadow, spot));
