import type { Bench } from "@t3-office/protocol";

export const NOTCHES = 9;
const METRES_A_NOTCH = 0.075;
const STANDS_FOR = 6;

export interface Order {
  readonly notch: number;
  readonly from: number;
  readonly since: number;
  readonly isStopping: boolean;
}

export const TIMETABLE: Order = { notch: 4, from: 0, since: 0, isStopping: false };

export function readOrder(note: Pick<Bench, "work" | "at"> | null): Order {
  if (!note) return TIMETABLE;
  const [notch, from, stop] = note.work.split(" ");
  return { notch: Number(notch), from: Number(from), since: note.at / 1000, isStopping: stop === "stop" };
}

export function writeOrder({ notch, from, isStopping }: Pick<Order, "notch" | "from" | "isStopping">): string {
  return `${notch} ${from.toFixed(3)} ${isStopping ? "stop" : "go"}`;
}

export function travelledAt({ notch, from, since, isStopping }: Order, clock: number, round: number, stop: number): number {
  const speed = notch * METRES_A_NOTCH;
  const gone = Math.max(0, clock - since) * speed;
  if (!isStopping || notch === 0) return from + gone;
  const ahead = (((stop - from) % round) + round) % round;
  return from + Math.max(Math.min(gone, ahead), gone - STANDS_FOR * speed);
}

export function isStanding(order: Order, clock: number, round: number, stop: number): boolean {
  const [now, soon] = [clock, clock + 0.05].map((at) => travelledAt(order, at, round, stop));
  return soon! - now! < 1e-6;
}
