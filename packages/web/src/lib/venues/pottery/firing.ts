import type { Bench } from "@t3-office/protocol";
import { FIRING } from "./making.ts";

const SHUTS = 1_600;
const OPENS = 2_400;
export const DOOR = { open: -2, shut: 0 } as const;
const EMBERS = 20_000;
const FLICKER = [[7.3, 0.06], [12.7, 0.04], [23.1, 0.03]] as const;

export interface KilnState {
  readonly door: number;
  readonly fire: number;
  readonly isFiring: boolean;
}

const ease = (share: number) => {
  const held = Math.max(0, Math.min(1, share));
  return held * held * (3 - 2 * held);
};

export function kilnAt(bench: Pick<Bench, "at"> | null, now: number): KilnState {
  const age = bench ? now - bench.at : Infinity;
  const isShut = ease(age / SHUTS) * (1 - ease((age - FIRING) / OPENS));
  const flicker = FLICKER.reduce((sum, [pace, size]) => sum + Math.sin((now / 1000) * pace) * size, 0.87);
  const heat = ease((age - SHUTS) / 3_000) * (1 - ease((age - FIRING) / EMBERS));
  return { door: DOOR.open + (DOOR.shut - DOOR.open) * isShut, fire: heat * flicker, isFiring: age < FIRING };
}
