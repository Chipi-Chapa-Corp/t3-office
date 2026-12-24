import type { Vec } from "../world/sculptor.ts";
import { SIDES, type Side } from "./anatomy.ts";
import { smooth } from "./form.ts";

const BEATS_PER_SECOND = 116 / 60;
const BEATS_PER_MOVE = 8;
const APART = 2.5;

type Move = (beat: number, side: Side) => Vec;

export interface Routine {
  readonly moves: readonly Move[];
  readonly aside: number;
  readonly dip: number;
  readonly twist: number;
  readonly nod: number;
  readonly tilt: number;
  readonly step: number;
}

const swayAt = (beat: number) => Math.sin(beat * Math.PI);
const dipAt = (beat: number) => 0.5 + 0.5 * Math.cos(beat * Math.PI * 2);

const pumpFists: Move = (beat, side) => [side * 0.24 + swayAt(beat) * 0.05, 1.14 + side * swayAt(beat) * 0.13, 0.32];
const pointAtTheSky: Move = (beat, side) => {
  const up = side < 0 ? 0.5 + swayAt(beat + 0.5) * 0.5 : 0;
  return [side * (0.2 + up * 0.22), 0.98 + up * 0.76, 0.2 - up * 0.04];
};
const waveOverhead: Move = (beat, side) => [side * 0.2 + swayAt(beat) * 0.13, 1.71 - Math.abs(swayAt(beat)) * 0.03, 0.12];
const rollForearms: Move = (beat, side) => {
  const turn = beat * Math.PI * 2 + (side < 0 ? 0 : Math.PI);
  return [side * 0.05, 1.18 + Math.sin(turn) * 0.08, 0.32 + Math.cos(turn) * 0.07];
};
const raiseTheRoof: Move = (beat, side) => [side * 0.3, 1.72 - dipAt(beat) * 0.26, 0.12];
const clapOnTwo: Move = (beat, side) => [side * (0.05 + 0.13 * (1 + Math.cos(beat * Math.PI))), 1.24, 0.34];
const swingLow: Move = (beat, side) => [side * 0.3 + swayAt(beat) * 0.14, 0.96 + side * swayAt(beat) * 0.07, 0.2];

export const STEPPER: Routine = { moves: [pumpFists, pointAtTheSky, rollForearms, waveOverhead], aside: 0.75, dip: 0.03, twist: 0.22, nod: 0.16, tilt: 0.07, step: 0.05 };
const BOUNCER: Routine = { moves: [raiseTheRoof, pumpFists, raiseTheRoof, rollForearms], aside: 0.2, dip: 0.075, twist: 0.08, nod: 0.24, tilt: 0.02, step: 0 };
const SWAYER: Routine = { moves: [swingLow, clapOnTwo, waveOverhead, clapOnTwo], aside: 1, dip: 0.015, twist: 0.38, nod: 0.06, tilt: 0.13, step: 0.03 };
export const ROUTINES: readonly Routine[] = [STEPPER, BOUNCER, SWAYER];

export interface Dancer {
  readonly routine: Routine;
  readonly behind: number;
}

export function dancerFrom(random: () => number): Dancer {
  const pick = Math.floor(random() * ROUTINES.length * 4);
  return { routine: ROUTINES[pick % ROUTINES.length]!, behind: Math.floor(pick / ROUTINES.length) * APART };
}

export const ownBeat = (seconds: number): number => seconds * BEATS_PER_SECOND;

export function danceAt(beat: number, { aside, dip, twist, nod, tilt, step }: Routine) {
  const [sway, dipped] = [swayAt(beat), dipAt(beat)];
  return { aside: sway * aside, drop: 0.012 + dipped * dip, twist: Math.sin((beat * Math.PI) / 2) * twist, nod: dipped * nod, tilt: sway * tilt, lifts: SIDES.map((side) => Math.max(0, -side * sway) * step) as [number, number] };
}

export function handAt(beat: number, side: Side, { moves }: Routine): Vec {
  const turn = beat / BEATS_PER_MOVE;
  const move = Math.floor(turn);
  const [now, next] = [0, 1].map((later) => moves[(move + later) % moves.length]!(beat, side)) as [Vec, Vec];
  const share = smooth(BEATS_PER_MOVE - 1, BEATS_PER_MOVE, (turn - move) * BEATS_PER_MOVE);
  return [now[0] + (next[0] - now[0]) * share, now[1] + (next[1] - now[1]) * share, now[2] + (next[2] - now[2]) * share];
}
