import type { Deed } from "@t3-office/protocol";

export const SAT = "sat";
export const ROSE = "rose";
export const COMES = { robin: 45, tea: 110, clearing: 190, sun: 260 } as const;
const TAKES = 14;

export type Gift = keyof typeof COMES;

export function stillSince(deeds: readonly Deed[]): number | null {
  const last = deeds.findLast(({ what }) => what === SAT || what === ROSE);
  if (last?.what !== SAT) return null;
  const before = deeds.slice(0, deeds.indexOf(last)).findLastIndex(({ what }) => what === ROSE);
  return deeds.slice(before + 1).find(({ what }) => what === SAT)!.at / 1000;
}

export function given(gift: Gift, deeds: readonly Deed[], clock: number): number {
  const since = stillSince(deeds);
  if (since === null) return 0;
  const share = Math.min(1, Math.max(0, (clock - since - COMES[gift]) / TAKES));
  return share * share * (3 - 2 * share);
}
