import type { Deed } from "@t3-office/protocol";
import { HALL, KEEPER } from "./sizes.ts";
import type { Wall } from "./walls.ts";

export interface Skirting {
  readonly around: number;
  readonly deep: number;
}

export interface Noise extends Skirting {
  readonly at: number;
}

export interface Whereabouts extends Skirting {
  readonly heading: readonly [around: number, deep: number];
  readonly goal: Skirting;
  readonly isWalking: boolean;
  readonly since: number;
}

const SAME = 0.02;
const lap = (around: number): number => ((around % HALL.around) + HALL.around) % HALL.around;
const shortest = (from: number, to: number): number => {
  const ahead = lap(to - from);
  return ahead > HALL.around / 2 ? ahead - HALL.around : ahead;
};

export const onWall = (wall: Wall, aside: number, deep: number): Skirting => ({ around: wall * 16 + aside + HALL.half, deep });
export const wallOf = ({ around }: Skirting): Wall => Math.floor(lap(around) / 16) as Wall;
export const asideOf = ({ around }: Skirting): number => lap(around) - wallOf({ around, deep: 0 }) * 16 - HALL.half;
export const apart = (a: Skirting, b: Skirting): number => Math.hypot(shortest(a.around, b.around), b.deep - a.deep);

export const HOME = onWall(1, 0, 32.6);
export const SLOT = onWall(2, 7.2, 52);
export const BELLS: Readonly<Record<string, Skirting>> = { ring0: onWall(1, -5.6, 22), ring1: SLOT };
const RATTLE = /^rattle ([0-3]) (-?\d+) (-?\d+)$/;

export const rattle = (wall: Wall, aside: number, deep: number): string => `rattle ${wall} ${Math.round(aside * 10)} ${Math.round(deep * 10)}`;

export function noisesIn(deeds: readonly Pick<Deed, "what" | "at">[]): Noise[] {
  return deeds.flatMap(({ what, at }) => {
    const bell = BELLS[what];
    if (bell) return [{ ...bell, at: at / 1000 }];
    const heard = RATTLE.exec(what);
    return heard ? [{ ...onWall(Number(heard[1]) as Wall, Number(heard[2]) / 10, Number(heard[3]) / 10), at: at / 1000 }] : [];
  });
}

function walk(from: Skirting, to: Skirting, seconds: number): Whereabouts {
  const [across, along] = [shortest(from.around, to.around), to.deep - from.deep];
  const long = Math.hypot(across, along);
  const gone = Math.min(long, Math.max(0, seconds - KEEPER.wonders) * KEEPER.pace);
  const share = long < SAME ? 1 : gone / long;
  return {
    around: lap(from.around + across * share),
    deep: from.deep + along * share,
    heading: long < SAME ? [0, 1] : [across / long, along / long],
    goal: to,
    isWalking: share < 1,
    since: seconds - KEEPER.wonders - long / KEEPER.pace,
  };
}

export function findKeeper(began: Skirting, noises: readonly Noise[], clock: number): Whereabouts {
  let [here, goal, since] = [began, began, -Infinity];
  for (const noise of noises) {
    if (since !== -Infinity) here = walk(here, goal, noise.at - since);
    [goal, since] = [noise, noise.at];
  }
  return since === -Infinity ? { ...began, heading: [0, 1], goal: began, isWalking: false, since: Infinity } : walk(here, goal, clock - since);
}

export const isInSlot = ({ goal, since }: Whereabouts): boolean => apart(goal, SLOT) < SAME && since > KEEPER.settles;
