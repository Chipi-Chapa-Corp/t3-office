import type { Vec } from "../../world/sculptor.ts";

export type Spot = readonly [across: number, out: number];

export interface Tower {
  readonly at: Spot;
  readonly round: number;
  readonly high: number;
}

export interface Shadow {
  readonly at: Spot;
  readonly turn: number;
  readonly long: number;
  readonly near: number;
  readonly far: number;
}

const TOE = 0.12;

export function shadowOf({ at, round, high }: Tower, [mx, my, mz]: Vec): Shadow {
  const [across, out] = [at[0] - mx, at[1] - mz];
  const grows = my / (my - high);
  return { at, turn: Math.atan2(across, out), long: Math.hypot(across, out) * (grows - 1), near: round, far: round * grows };
}

export function carries({ at, turn, long, near, far }: Shadow, [x, z]: Spot): boolean {
  const [dx, dz, sin, cos] = [x - at[0], z - at[1], Math.sin(turn), Math.cos(turn)];
  const [along, aside] = [dx * sin + dz * cos, Math.abs(dx * cos - dz * sin)];
  return along > -near - TOE && along < long + TOE && aside < near + ((far - near) * Math.max(0, along)) / long + TOE;
}
