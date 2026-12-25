import type { Vec } from "../../../world/sculptor.ts";
import { SEA } from "./ship.ts";

export const CALLED = "blows";
export const ROUND = 110;
export const EYE = { ahead: 5.5, across: 1.93, up: -0.5 } as const;
export const TAIL_JOINT: Vec = [0, 0.2, 8.1];

const FULL_TURN = Math.PI * 2;
const COURSE = { across: 18, along: 40, deep: -8.6, awash: SEA - 0.7 } as const;
const VISIT = { dives: 4, comes: 10, rises: [8.5, 14], sinks: [27, 32], goes: 31, lasts: 41 } as const;
const BESIDE = { at: [-7.7, -3.7, 3.1], pitch: 0.96 } as const;
const BLOWS = { every: 8, lasts: 2.6 } as const;
const SEEN_FROM = 0.86;

export interface Whale {
  readonly at: Vec;
  readonly heading: number;
  readonly pitch: number;
  readonly blow: number;
  readonly isInSight: boolean;
  readonly beside: number;
}

function smooth(share: number): number {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
}

function between(since: number, [from, to]: readonly [number, number]): number {
  return smooth((since - from) / (to - from));
}

export function isVisiting(since: number): boolean {
  return since >= 0 && since < VISIT.lasts;
}

export function whaleAt(clock: number, calledAt: number | null): Whale {
  const angle = ((clock % ROUND) / ROUND) * FULL_TURN;
  const away = (1 - Math.cos(angle)) / 2;
  const up = COURSE.deep + (COURSE.awash - COURSE.deep) * smooth((away - 0.55) / 0.3);
  const course: Vec = [COURSE.across * (Math.cos(angle) - 1), up, -COURSE.along * Math.sin(angle)];
  const turned = Math.atan2(COURSE.across * Math.sin(angle), COURSE.along * Math.cos(angle));
  const since = calledAt === null ? Infinity : clock - calledAt;
  const isHere = isVisiting(since);
  const near = isHere ? between(since, [0, VISIT.comes]) - between(since, [VISIT.goes, VISIT.lasts]) : 0;
  const dived = isHere ? between(since, [0, VISIT.dives]) - between(since, [VISIT.lasts - VISIT.dives, VISIT.lasts]) : 0;
  const beside = isHere ? between(since, VISIT.rises) - between(since, VISIT.sinks) : 0;
  const mix = (from: number, to: number) => from + (to - from) * near;
  const blowing = clock % BLOWS.every;
  return {
    at: [mix(course[0], BESIDE.at[0]), course[1] + (COURSE.deep - course[1]) * dived + (BESIDE.at[1] - COURSE.deep) * beside, mix(course[2], BESIDE.at[2])],
    heading: mix(turned < 0 ? turned + FULL_TURN : turned, FULL_TURN),
    pitch: BESIDE.pitch * beside - 0.12 * Math.sin(angle) * (1 - near) - (since < VISIT.dives ? 0.5 * Math.sin(dived * Math.PI) : 0),
    blow: away > SEEN_FROM && blowing < BLOWS.lasts && !isHere ? Math.sin((blowing / BLOWS.lasts) * Math.PI) : 0,
    isInSight: away > SEEN_FROM && !isHere,
    beside,
  };
}
