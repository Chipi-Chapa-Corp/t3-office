import { BALL_RADIUS, BALL_WEIGHTS, LANE, type ShotRecord } from "@t3-office/protocol/bowling";
import { APPROACH } from "./hall.ts";

export const SWING = { back: 0.75, best: 1.08, until: 1.32 } as const;
const REACH = { back: -1.25, through: 1 } as const;
const PACE = { standing: 5.4, perMetre: 1.05, perKilogram: -0.13 } as const;
const OFF_LINE = 0.11;
const WRIST = 17;
const WIDEST = LANE.halfWidth - BALL_RADIUS - 0.001;

export interface Stand {
  readonly aside: number;
  readonly heading: number;
  readonly run: number;
  readonly ball: number;
}

const ease = (share: number) => share * share * (3 - 2 * share);
const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

export function armAt(second: number): number {
  if (second <= SWING.back) return REACH.back * ease(second / SWING.back);
  const share = Math.min(1, (second - SWING.back) / (SWING.until - SWING.back));
  return REACH.back + (REACH.through - REACH.back) * share * share * (2.56 - 1.56 * share);
}

export function isInTime(second: number): boolean {
  return second > SWING.back;
}

export function shotOf({ aside, heading, run, ball }: Stand, released: number, wrist: number): ShotRecord {
  const error = Math.min(released, SWING.until) - SWING.best;
  const missed = Math.sign(error) * Math.max(0, Math.abs(error) - 0.035) * OFF_LINE;
  const pace = PACE.standing + PACE.perMetre * Math.min(run, APPROACH) + PACE.perKilogram * (BALL_WEIGHTS[ball]! - BALL_WEIGHTS[0]);
  return {
    acrossMm: Math.round(clamp(-aside, WIDEST) * 1000),
    slopePer10000: Math.round(clamp(missed - Math.tan(heading), 0.09) * 10_000),
    speedCm: Math.round(pace * 100),
    hookPer100: Math.round(clamp(-wrist, 1) * WRIST * 100),
    ball,
  };
}
