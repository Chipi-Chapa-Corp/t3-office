import { isOnTheWay, lengthOf, POINTS, STOP_NAMES, STOPS, type Stop, type Track } from "./track.ts";

export const NOTCHES = 4;
export const PACE_A_NOTCH = 1.7;
const GAINS = 1.1;
const BRAKES = 1.9;
const CATCHES = 3.5;
const STANDS_WITHIN = 0.05;

export interface Order {
  readonly notch: number;
  readonly track: Track;
  readonly next: Track;
  readonly from: number;
  readonly pace: number;
  readonly since: number;
}

export interface Ride {
  readonly track: Track;
  readonly along: number;
  readonly pace: number;
}

export function readOrder(note: { readonly work: string; readonly at: number } | null, start: Stop): Order {
  if (!note) return { notch: 0, track: "loop", next: "loop", from: STOPS[start].at, pace: 0, since: 0 };
  const [notch, track, next, from, pace] = note.work.split(" ");
  return { notch: Number(notch), track: track as Track, next: next as Track, from: Number(from), pace: Number(pace), since: note.at / 1000 };
}

export function writeOrder({ notch, track, next, from, pace }: Omit<Order, "since">): string {
  return `${notch} ${track} ${next} ${from.toFixed(3)} ${pace.toFixed(3)}`;
}

function markWithin({ track, next, from, pace }: Order): number {
  const natural = (pace * pace) / (2 * BRAKES);
  const length = lengthOf(track);
  const ahead = STOP_NAMES.flatMap((stop) => [...(isOnTheWay(stop, track) ? [STOPS[stop].at - from] : []), ...(isOnTheWay(stop, next) ? [STOPS[stop].at + length - from] : [])]);
  return ahead.find((away) => away > 0 && Math.abs(away - natural) < CATCHES) ?? natural;
}

function movedBy(order: Order, seconds: number): { readonly gone: number; readonly pace: number } {
  const { notch, pace } = order;
  const goal = notch * PACE_A_NOTCH;
  if (pace === goal) return { gone: pace * seconds, pace };
  const rate = goal > pace ? GAINS : goal > 0 ? -BRAKES : -(pace * pace) / (2 * markWithin(order));
  const changesFor = Math.min(seconds, (goal - pace) / rate);
  const now = changesFor < seconds ? goal : pace + rate * changesFor;
  return { gone: pace * changesFor + (rate * changesFor * changesFor) / 2 + goal * (seconds - changesFor), pace: now };
}

export function rideAt(order: Order, clock: number): Ride {
  const { gone, pace } = movedBy(order, Math.max(0, clock - order.since));
  let [along, track]: [number, Track] = [order.from + gone, order.track];
  while (along >= lengthOf(track)) [along, track] = [along - lengthOf(track), order.next];
  if (along < POINTS) track = order.next;
  return { track, along, pace };
}

export function changeOrder(order: Order, clock: number, change: Partial<Pick<Order, "notch" | "next">>): Omit<Order, "since"> {
  const { track, along, pace } = rideAt(order, clock);
  const next = change.next ?? order.next;
  return { notch: change.notch ?? order.notch, next, track: along < POINTS ? next : track, from: along, pace };
}

export function standsAt({ track, along, pace }: Ride): Stop | null {
  if (pace > 0) return null;
  return STOP_NAMES.find((stop) => isOnTheWay(stop, track) && Math.abs(STOPS[stop].at - along) < STANDS_WITHIN) ?? null;
}
