import type { Deed } from "@t3-office/protocol";
import type { Vec } from "../../../world/sculptor.ts";
import { hash } from "../wing/sentence.ts";

export const PACE = 1.15;
export const REACH = 18;
export const RIPPLE = 12;
export const SIDES = [-1, 1] as const;
export const REACHES_SEEN = 10;
export const STEERS = { left: "left", right: "right" } as const;

const BEHIND = 55;
const ISLAND_EVERY = 13;
const ASIDE = 9;
const TURNS_OVER = 46;
const PLAIN = ["trees", "trees", "trees", "willows", "willows", "bluff", "reeds", "reeds", "cabin"] as const;

export type Bank = (typeof PLAIN)[number] | "village" | "campfire";

export interface Shore {
  readonly bank: Bank;
  readonly at: Vec;
}

export interface Island {
  readonly number: number;
  readonly ahead: number;
}

const travelled = (clock: number) => clock * PACE;
const smooth = (share: number) => share * share * (3 - 2 * share);

export function islandNear(clock: number): Island {
  const number = Math.round(travelled(clock) / (ISLAND_EVERY * REACH));
  return { number, ahead: number * ISLAND_EVERY * REACH - travelled(clock) };
}

function steeredAt(deeds: readonly Deed[], island: number): -1 | 1 {
  const decidedAt = ((island * ISLAND_EVERY * REACH - TURNS_OVER) / PACE) * 1000;
  const order = deeds.findLast(({ what, at }) => (what === STEERS.left || what === STEERS.right) && at < decidedAt);
  return order?.what === STEERS.left ? -1 : 1;
}

export function drift(clock: number, deeds: readonly Deed[]): number {
  const { number, ahead } = islandNear(clock);
  const share = Math.max(0, 1 - Math.abs(ahead) / TURNS_OVER);
  return steeredAt(deeds, number) * ASIDE * smooth(share);
}

export function shoreAt(clock: number, side: -1 | 1, slot: number): Shore {
  const from = Math.ceil((travelled(clock) - BEHIND) / REACH);
  const mile = from + ((((slot - from) % REACHES_SEEN) + REACHES_SEEN) % REACHES_SEEN);
  const isByIsland = mile % ISLAND_EVERY === 0;
  const bend = 3 * Math.sin(mile * 0.7) + 2 * Math.sin(mile * 1.9);
  return {
    bank: isByIsland ? (side < 0 ? "village" : "campfire") : PLAIN[hash(`${side}:${mile}`, 11) % PLAIN.length]!,
    at: [side * 21 + bend * (isByIsland ? 0 : 1), 0, travelled(clock) - mile * REACH],
  };
}

export function rippleAt(clock: number): number {
  return travelled(clock) % RIPPLE;
}
