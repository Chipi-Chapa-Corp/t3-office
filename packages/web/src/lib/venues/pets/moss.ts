import type { Vec } from "../../world/sculptor.ts";
import { type Note, wander } from "./clockwork.ts";
import { DEN } from "./sizes.ts";

export const TRUSTS = 5;
const NIGHT = { from: 22, to: 6 } as const;
const PATIENCE = { eyes: 4, trusts: 11 } as const;

export interface Trust {
  readonly level: number;
  readonly day: number;
}

export function readTrust(note: Note): Trust {
  const [, level, day] = /^([1-5]):(\d{1,6})$/.exec(note?.work ?? "") ?? [];
  return level && day ? { level: Number(level), day: Number(day) } : { level: 0, day: 0 };
}

export function growTrust({ level, day }: Trust, today: number, still: number): string | null {
  return today > day && level < TRUSTS && still > PATIENCE.trusts ? `${level + 1}:${today}` : null;
}

export const NEST: Vec = [DEN.x1 - 0.36, 0, DEN.z0 + 0.42];
export const BOWL: Vec = [DEN.x0 + 1.2, 0, DEN.z0 + 1.55];
const WAY_OUT: readonly Vec[] = [NEST, NEST, [DEN.x1 - 0.42, 0, DEN.z0 + 0.95], [DEN.x1 - 0.75, 0, DEN.z0 + 1.4], [BOWL[0] + 0.28, 0, BOWL[2] + 0.05], [BOWL[0] + 0.28, 0, BOWL[2] + 0.05]];

export function mossGoal(level: number, clock: number, sitter: Vec | null): Vec {
  const spot = WAY_OUT[level]!;
  if (level < TRUSTS || !sitter) return [spot[0] + wander(clock, 61, 19) * 0.05 * level, 0, spot[2] + wander(clock, 62, 23) * 0.05 * level];
  const away = Math.hypot(spot[0] - sitter[0], spot[2] - sitter[2]);
  const share = Math.max(0, 1 - 0.55 / away);
  return [spot[0] + (sitter[0] - spot[0]) * share, 0, spot[2] + (sitter[2] - spot[2]) * share];
}

export const isShy = (still: number): boolean => still < PATIENCE.eyes;
export const isNight = (hour: number): boolean => hour >= NIGHT.from || hour < NIGHT.to;
