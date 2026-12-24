import type { Bench } from "@t3-office/protocol";
import { BARS } from "./sizes.ts";

const TAU = Math.PI * 2;
export const PERIODS = [1.4, 3.2, 8] as const;

export interface Rate {
  readonly nth: number;
  readonly phase: number;
  readonly since: number;
}

export function readRate(note: Pick<Bench, "work" | "at"> | null): Rate {
  if (!note) return { nth: 0, phase: 0, since: 0 };
  const [nth, phase] = note.work.split(" ").map(Number);
  return { nth: nth!, phase: phase!, since: note.at / 1000 };
}

export const phaseAt = ({ nth, phase, since }: Rate, clock: number): number => (phase + ((clock - since) / PERIODS[nth]!) * TAU) % TAU;

export const turnRate = (rate: Rate, clock: number): string => `${(rate.nth + 1) % PERIODS.length} ${phaseAt(rate, clock).toFixed(4)}`;

export const heightOf = (bar: number, phase: number): number => (BARS.top / 2) * (1 - Math.cos(phase - (bar / BARS.count) * TAU));
