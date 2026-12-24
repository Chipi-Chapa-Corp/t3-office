import type { Vec } from "../world/sculptor.ts";
import type { Side } from "./anatomy.ts";
import { smooth } from "./form.ts";

const BEATS_PER_SECOND = 116 / 60;
const BEATS_PER_MOVE = 8;

type Move = (beat: number, side: Side) => Vec;

const swayAt = (beat: number) => Math.sin(beat * Math.PI);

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
const MOVES: readonly Move[] = [pumpFists, pointAtTheSky, rollForearms, waveOverhead];

export const ownBeat = (seconds: number): number => seconds * BEATS_PER_SECOND;

export function danceAt(beat: number) {
  const dip = 0.5 + 0.5 * Math.cos(beat * Math.PI * 2);
  return { aside: swayAt(beat) * 0.75, drop: 0.012 + dip * 0.03, twist: Math.sin((beat * Math.PI) / 2) * 0.22, nod: dip * 0.16, tilt: swayAt(beat) * 0.07 };
}

export function handAt(beat: number, side: Side): Vec {
  const turn = beat / BEATS_PER_MOVE;
  const move = Math.floor(turn);
  const [now, next] = [0, 1].map((later) => MOVES[(move + later) % MOVES.length]!(beat, side)) as [Vec, Vec];
  const share = smooth(BEATS_PER_MOVE - 1, BEATS_PER_MOVE, (turn - move) * BEATS_PER_MOVE);
  return [now[0] + (next[0] - now[0]) * share, now[1] + (next[1] - now[1]) * share, now[2] + (next[2] - now[2]) * share];
}
