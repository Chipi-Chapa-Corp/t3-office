import { z } from "zod";
import { BALL_RADIUS, LANE } from "./lane.ts";

const whole = ([from, to]: readonly [number, number]) => z.number().int().min(from).max(to);
const ASIDE = Math.floor((LANE.halfWidth - BALL_RADIUS) * 1000);
export const BALL_WEIGHTS = [3.6, 5, 6.8] as const;

export const SHOT_RANGES = {
  ball: [0, BALL_WEIGHTS.length - 1],
  acrossMm: [-ASIDE, ASIDE],
  slopePer10000: [-900, 900],
  speedCm: [300, 1000],
  hookPer100: [-3000, 3000],
} as const;

export const ShotSchema = z.object({
  ball: whole(SHOT_RANGES.ball),
  acrossMm: whole(SHOT_RANGES.acrossMm),
  slopePer10000: whole(SHOT_RANGES.slopePer10000),
  speedCm: whole(SHOT_RANGES.speedCm),
  hookPer100: whole(SHOT_RANGES.hookPer100),
});
export type ShotRecord = z.infer<typeof ShotSchema>;

export interface Shot {
  readonly across: number;
  readonly slope: number;
  readonly speed: number;
  readonly hook: number;
  readonly mass: number;
}

export interface StandingPin {
  readonly spot: number;
  readonly x: number;
  readonly z: number;
}

export function readShot({ acrossMm, slopePer10000, speedCm, hookPer100, ball }: ShotRecord): Shot {
  return { across: acrossMm / 1000, slope: slopePer10000 / 10_000, speed: speedCm / 100, hook: hookPer100 / 100, mass: BALL_WEIGHTS[ball]! };
}
