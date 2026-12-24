import type { Deed } from "@t3-office/protocol";

export const ECHO = 10;

export interface Span {
  readonly from: number;
  readonly to: number;
}

export interface Hold extends Span {
  readonly who: string;
  readonly at: string;
}

export const STEP_ON = "+";
const STEP_OFF = "-";

export const secondsOf = ({ at }: Deed): number => at / 1000;

export function readHolds(deeds: readonly Deed[], present: ReadonlySet<string>): Hold[] {
  const holds: Hold[] = [];
  const open = new Map<string, Hold>();
  const close = (who: string, to: number) => {
    const hold = open.get(who);
    if (hold) holds.push({ ...hold, to });
    open.delete(who);
  };
  for (const deed of deeds) {
    const isOn = deed.what.startsWith(STEP_ON);
    if (!isOn && !deed.what.startsWith(STEP_OFF)) continue;
    close(deed.who, secondsOf(deed));
    if (isOn) open.set(deed.who, { who: deed.who, at: deed.what.slice(1), from: secondsOf(deed), to: Infinity });
  }
  for (const hold of open.values()) if (present.has(hold.who)) holds.push(hold);
  return holds;
}

export const stepOn = (place: string): string => STEP_ON + place;
export const stepOff = (place: string): string => STEP_OFF + place;

export function echoesOf(holds: readonly Hold[], place: string, selves: number, first = 1): Span[] {
  const nths = Array.from({ length: selves + 1 - first }, (_, i) => (first + i) * ECHO);
  return unite(holds.filter(({ at }) => at === place).flatMap(({ from, to }) => nths.map((late) => ({ from: from + late, to: to + late }))));
}

export const pressedAt = (holds: readonly Hold[], place: string, selves: number): Span[] => echoesOf(holds, place, selves, 0);

export function unite(spans: readonly Span[]): Span[] {
  const united: Span[] = [];
  for (const span of spans.toSorted((a, b) => a.from - b.from)) {
    const last = united.at(-1);
    if (last && span.from <= last.to) united[united.length - 1] = { from: last.from, to: Math.max(last.to, span.to) };
    else united.push(span);
  }
  return united;
}

export function meet(a: readonly Span[], b: readonly Span[]): Span[] {
  return a.flatMap((one) => b.flatMap((other) => {
    const both = { from: Math.max(one.from, other.from), to: Math.min(one.to, other.to) };
    return both.from < both.to ? [both] : [];
  }));
}

export const isWithin = (spans: readonly Span[], clock: number): boolean => spans.some(({ from, to }) => from <= clock && clock < to);

export interface Footprint {
  readonly clock: number;
  readonly at: readonly [across: number, up: number, out: number];
  readonly turn: number;
  readonly speed: number;
  readonly isSeated: boolean;
}

const PRINTS_A_SECOND = 20;

export class Trail {
  readonly #prints: Footprint[] = [];

  constructor(readonly memory: number) {}

  leave(print: Footprint): void {
    const last = this.#prints.at(-1);
    if (last && print.clock - last.clock < 1 / PRINTS_A_SECOND) return;
    this.#prints.push(print);
    const forgotten = this.#prints.findIndex(({ clock }) => clock > print.clock - this.memory);
    if (forgotten > 1) this.#prints.splice(0, forgotten - 1);
  }

  at(clock: number): Footprint | null {
    const next = this.#prints.findIndex((print) => print.clock >= clock);
    if (next < 1) return null;
    const [before, after] = [this.#prints[next - 1]!, this.#prints[next]!];
    const share = (clock - before.clock) / (after.clock - before.clock);
    const between = (from: number, to: number) => from + (to - from) * share;
    const swing = Math.atan2(Math.sin(after.turn - before.turn), Math.cos(after.turn - before.turn));
    return {
      clock,
      at: [between(before.at[0], after.at[0]), between(before.at[1], after.at[1]), between(before.at[2], after.at[2])],
      turn: before.turn + swing * share,
      speed: between(before.speed, after.speed),
      isSeated: before.isSeated,
    };
  }
}
