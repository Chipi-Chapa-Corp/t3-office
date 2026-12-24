import { smooth } from "../people/form.ts";

const STROKE = { raised: 0.38, hits: 0.5, rebounds: 0.8, ends: 1.25 } as const;
const HANGS_BY = 0.71;
const PACE = Math.sqrt(9.81 / HANGS_BY);
const SETTLES_IN = 2.4;
const SHIVER = { pace: 62, reach: 0.012, settlesIn: 0.45 } as const;
const REBOUND = 0.55;

export const HIT_AFTER = STROKE.hits;
export const STROKE_SECONDS = STROKE.ends;
export const SWING_SECONDS = 12;

export interface Stroke {
  readonly grasp: number;
  readonly swung: number;
}

export function strokeAt(seconds: number): Stroke {
  const { raised, hits, rebounds, ends } = STROKE;
  const swung = seconds < hits ? smooth(raised, hits, seconds) ** 1.6 : 1 - REBOUND * smooth(hits, rebounds, seconds);
  return { grasp: smooth(0, raised, seconds) * (1 - smooth(rebounds, ends, seconds)), swung };
}

export function swingAt(sinceHit: number, push: number): { readonly tilt: number; readonly shiver: number } {
  if (sinceHit <= 0) return { tilt: 0, shiver: 0 };
  return {
    tilt: push * Math.exp(-sinceHit / SETTLES_IN) * Math.sin(PACE * sinceHit),
    shiver: SHIVER.reach * Math.exp(-sinceHit / SHIVER.settlesIn) * Math.sin(SHIVER.pace * sinceHit),
  };
}
