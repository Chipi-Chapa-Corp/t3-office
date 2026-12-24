import type { Bench } from "@t3-office/protocol";
import { ease } from "../openness.ts";
import { WHEEL } from "./sizes.ts";

export type Measure = "weights" | "wedge";

export interface Order {
  readonly against: Measure;
  readonly wanted: number;
  readonly cut: number | null;
  readonly tipped: number;
}

type Note = Pick<Bench, "work" | "at">;

export const TIMES = { wireDown: 0.25, lands: 1.1, settles: 3, refills: 0.9 } as const;

const HEAVIEST = 7;
const FIRST: Order = { against: "weights", wanted: 9, cut: null, tipped: HEAVIEST };
const THINNEST = 2;
const SWEEP_SECONDS = 4.4;
const LIGHTEST_ORDER = 5;
const ORDERS = 11;
const TILT = { perSlice: 0.043, calmsBy: 1.6, swings: 5 } as const;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function readOrder(note: Note | null): Order {
  const [, against, wanted, tipped, cut] = /^([ow])(\d+)t(-?\d+)(?:c(\d+))?$/.exec(note?.work ?? "") ?? [];
  if (!wanted) return FIRST;
  return { against: against === "o" ? "weights" : "wedge", wanted: Number(wanted), tipped: Number(tipped), cut: cut ? Number(cut) : null };
}

export function writeOrder({ against, wanted, tipped, cut }: Order): string {
  return `${against === "weights" ? "o" : "w"}${wanted}t${tipped}${cut === null ? "" : `c${cut}`}`;
}

export function wireAt(clock: number): number {
  const share = (clock / SWEEP_SECONDS) % 1;
  const swept = share < 0.5 ? share * 2 : 2 - share * 2;
  return THINNEST + Math.min(WHEEL.slices - THINNEST, Math.floor(swept * (WHEEL.slices - THINNEST + 1)));
}

const heavierBy = ({ wanted, cut }: Order): number => (cut === null ? HEAVIEST : clamp(wanted - cut, -HEAVIEST, HEAVIEST));

export function orderWeights(done: Order): Order {
  return { against: "weights", wanted: LIGHTEST_ORDER + ((done.wanted * 3 + (done.cut ?? 0) * 7 + 4) % ORDERS), tipped: heavierBy(done), cut: null };
}

export function orderAgainst(done: Order, wedge: number): Order {
  return { against: "wedge", wanted: wedge, tipped: heavierBy(done), cut: null };
}

export function sinceNote(note: Note | null, clock: number): number {
  return note ? Math.max(0, clock - note.at / 1000) : Infinity;
}

export function tiltAt(order: Order, seconds: number): number {
  const heaviest = HEAVIEST * TILT.perSlice;
  if (order.cut === null) return order.tipped * TILT.perSlice + (heaviest - order.tipped * TILT.perSlice) * ease(seconds / TIMES.refills);
  const settled = seconds - TIMES.lands;
  if (settled <= 0) return heaviest;
  const level = heavierBy(order) * TILT.perSlice;
  return level + (heaviest - level) * Math.exp(-TILT.calmsBy * settled) * Math.cos(TILT.swings * settled);
}
