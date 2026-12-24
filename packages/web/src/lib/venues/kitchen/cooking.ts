import type { ThingState } from "@t3-office/protocol";

export type Made = NonNullable<ThingState["made"]>;

export interface Heat {
  readonly on: string;
  readonly off: string;
  readonly done: number;
  readonly burnt: number;
}

export function cookedFor(made: Made, { on, off }: Heat, now: number): number {
  let [seconds, since] = [0, null as number | null];
  for (const { what, at } of made) {
    if (what === on) since ??= at;
    if (what !== off || since === null) continue;
    seconds += (at - since) / 1000;
    since = null;
  }
  return since === null ? seconds : seconds + Math.max(0, now - since) / 1000;
}

export function donenessOf(seconds: number, { done, burnt }: Heat): number {
  return seconds < done ? seconds / done : Math.min(2, 1 + (seconds - done) / (burnt - done));
}
