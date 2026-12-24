import type { Bench } from "@t3-office/protocol";

export const POURS = 4;
export const SIPS = 4;

export interface Cup {
  readonly pours: number;
  readonly sips: number;
  readonly degree: number;
}

export const TIMES = { pours: 2.5, drains: 5, settles: 3.2, sips: 1.7 } as const;
const PER_DEGREE = 10;
const DARKEST = 99;

export const writeCup = ({ pours, sips, degree }: Cup): string => `${pours}${sips}${Math.min(DARKEST, Math.round(degree * PER_DEGREE))}`;
export const readCup = ({ work }: Pick<Bench, "work">): Cup => ({ pours: Number(work[0]), sips: Number(work[1]), degree: Number(work.slice(2)) / PER_DEGREE });

const HOUSE: readonly (Cup | null)[] = [null, { pours: 2, sips: 0, degree: 1 }, null, { pours: POURS, sips: 1, degree: 1 }];
export const cupIn = (bench: Bench | null, seat: number): Cup | null => (bench ? readCup(bench) : HOUSE[seat]!);

export function next(cup: Cup | null, seconds: number, freshDegree: number): Cup | null {
  if (!cup || cup.sips === SIPS) return cup && seconds < TIMES.sips ? null : { pours: 1, sips: 0, degree: freshDegree };
  if (cup.pours < POURS) return seconds > TIMES.pours ? { ...cup, pours: cup.pours + 1 } : null;
  return seconds > (cup.sips === 0 ? TIMES.settles : TIMES.sips) ? { ...cup, sips: cup.sips + 1 } : null;
}

export function fullness(cup: Cup, seconds: number): number {
  if (cup.sips > 0) return 1 - (cup.sips - 1 + (seconds > TIMES.sips / 2 ? 1 : 0)) / SIPS;
  return (cup.pours - 1 + Math.min(1, seconds / TIMES.drains)) / POURS;
}
