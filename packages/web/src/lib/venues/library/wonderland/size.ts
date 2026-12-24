import type { Deed } from "@t3-office/protocol";

export const SCALES = { small: 7, usual: 1, large: 0.58 } as const;
export type Size = keyof typeof SCALES;

export const DID = { drink: "drink", eat: "eat", key: "key", curtain: "curtain", unlock: "unlock" } as const;
export const TAKES = 2.6;

const ORDER = ["small", "usual", "large"] as const;
const START = ORDER.indexOf("usual");

export interface Growth {
  readonly size: Size;
  readonly scale: number;
  readonly isGrowing: boolean;
}

export function growthOf(deeds: readonly Deed[], clock: number): Growth {
  const bites = deeds.filter(({ what }) => what === DID.drink || what === DID.eat);
  const step = (at: number, { what }: Deed) => Math.min(ORDER.length - 1, Math.max(0, at + (what === DID.eat ? 1 : -1)));
  const before = bites.slice(0, -1).reduce(step, START);
  const last = bites.at(-1);
  if (!last) return { size: "usual", scale: SCALES.usual, isGrowing: false };
  const now = step(before, last);
  const share = Math.min(1, Math.max(0, (clock - last.at / 1000) / TAKES));
  const eased = share * share * (3 - 2 * share);
  const [from, to] = [SCALES[ORDER[before]!], SCALES[ORDER[now]!]];
  return { size: ORDER[now]!, scale: from * (to / from) ** eased, isGrowing: share < 1 };
}

export function sinceDone(deeds: readonly Deed[], what: string, clock: number): number {
  const done = deeds.find((deed) => deed.what === what);
  return done ? clock - done.at / 1000 : -1;
}
