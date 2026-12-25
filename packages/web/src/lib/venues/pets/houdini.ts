import { ease } from "../openness.ts";
import type { Vec } from "../../world/sculptor.ts";
import { chanceOf, type Note, turnAt } from "./clockwork.ts";
import { CAGE } from "./sizes.ts";
import { headingTo, lerp, type Whereabouts } from "./stroll.ts";

const STAYS = { least: 240, most: 780 } as const;
const PICKS_THE_LOCK = 25;
const MOVES_ON = 80;
const DASH = 2.2;
const TIRED_AFTER = 4;


export const LAIRS: readonly Whereabouts[] = [
  { at: [-4.05, 0, -0.4], look: 1.2 },
  { at: [1.5, 0, -0.35], look: -2.4 },
  { at: [-2.9, 0, -8.1], look: 0.6 },
  { at: [3.42, 0, -6.1], look: -1.4 },
  { at: [2.05, 0, -3.5], look: 0.9 },
  { at: [2.75, 0, -8.7], look: 0.5 },
  { at: [2.9, 0, -2.5], look: -2.1 },
];

const NOTE = /^(home|loose|dash) (\d{1,4})(?: (\d) (\d))?$/;

export interface Escapade {
  readonly times: number;
  readonly dashes: number;
  readonly lair: number | null;
  readonly place: Whereabouts;
  readonly isTryingTheLatch: boolean;
}

export const comeHome = (times: number): string => `home ${times}`;
export const slipAway = (times: number): string => `loose ${times}`;
export const dashFrom = ({ times, dashes, lair }: Escapade): string => `dash ${times} ${dashes + 1} ${lair}`;
export const isTired = ({ dashes }: Escapade): boolean => dashes >= TIRED_AFTER;

const inTheCage: Whereabouts = { at: [CAGE.x, CAGE.top + 0.05, CAGE.z], look: -Math.PI / 2 };

function lairOf(seed: number, count: number, first: number): number {
  const stride = 1 + Math.floor(chanceOf(seed, 31) * (LAIRS.length - 1));
  return (first + count * stride) % LAIRS.length;
}

export function houdiniAt(note: Note, clock: number): Escapade {
  const [, kind = "home", times = "0", dashes = "0", from = "0"] = NOTE.exec(note?.work ?? "") ?? [];
  const written = (note?.at ?? 0) / 1000;
  const known = { times: Number(times), dashes: Number(dashes) };
  const stays = kind === "home" && note ? STAYS.least + chanceOf(Math.floor(written), 32) * (STAYS.most - STAYS.least) : 0;
  const free = clock - written - stays;
  if (free < 0) return { ...known, lair: null, place: inTheCage, isTryingTheLatch: free > -PICKS_THE_LOCK };
  const seed = Math.floor(written) + known.dashes;
  const { count, since } = turnAt(free, MOVES_ON);
  const first = kind === "dash" ? (Number(from) + 1 + Math.floor(chanceOf(seed, 33) * (LAIRS.length - 1))) % LAIRS.length : Math.floor(chanceOf(seed, 34) * LAIRS.length);
  const lair = lairOf(seed, count, first);
  const outOf = count > 0 ? LAIRS[lairOf(seed, count - 1, first)]! : kind === "dash" ? LAIRS[Number(from)]! : { at: [CAGE.x - 0.7, 0, CAGE.z] as Vec };
  const { at, look } = LAIRS[lair]!;
  const share = ease(since / DASH);
  return { ...known, lair, place: { at: lerp(outOf.at, at, share), look: share < 0.98 ? headingTo(outOf.at, at) : look }, isTryingTheLatch: false };
}
