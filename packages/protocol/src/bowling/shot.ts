import { z } from "zod";
import { BALL_RADIUS, LANE } from "./lane.ts";

const whole = (from: number, to: number) => z.number().int().min(from).max(to);
const ASIDE = Math.floor((LANE.halfWidth - BALL_RADIUS) * 1000);
export const BALL_WEIGHTS = [3.6, 5, 6.8] as const;

export const ShotSchema = z.object({
  acrossMm: whole(-ASIDE, ASIDE),
  slopePer10000: whole(-900, 900),
  speedCm: whole(300, 1000),
  hookPer100: whole(-3000, 3000),
  ball: whole(0, BALL_WEIGHTS.length - 1),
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
