import type { Deed } from "@t3-office/protocol";
import type { Vec } from "../../../world/sculptor.ts";

export const CAME = "came";
export const GIFTS = ["coal", "purse", "carol", "leave", "turkey"] as const;
export type Gift = (typeof GIFTS)[number];
export const LINKS = 40;
export const REST = 7;
export const WARMS_IN = 5;
export const LINK_EVERY = 3;

export interface Evening {
  readonly given: number;
  readonly since: number;
  readonly wanted: Gift | null;
  readonly links: number;
  readonly warmth: number;
}

export function givenAt(deeds: readonly Deed[], gift: Gift): number | null {
  const deed = deeds.find(({ what }) => what === gift);
  return deed ? deed.at / 1000 : null;
}

export function eveningOf(deeds: readonly Deed[], clock: number): Evening {
  const missing = GIFTS.findIndex((gift) => givenAt(deeds, gift) === null);
  const given = missing < 0 ? GIFTS.length : missing;
  const last = given === 0 ? deeds.find(({ what }) => what === CAME) : deeds.find(({ what }) => what === GIFTS[given - 1]);
  const since = last ? clock - last.at / 1000 : 0;
  const share = Math.min(1, since / WARMS_IN);
  return {
    given,
    since,
    wanted: since > REST ? (GIFTS[given] ?? null) : null,
    links: given === GIFTS.length ? 0 : Math.min(LINKS, Math.max(0, Math.floor((since - REST) / LINK_EVERY))),
    warmth: given === 0 ? 0 : given - 1 + share * share * (3 - 2 * share),
  };
}

export function linkAt(link: number): { readonly at: Vec; readonly turn: number } {
  const spot = (share: number): readonly [number, number] => [2.05 - 3.45 * share + 0.5 * Math.sin(share * Math.PI * 2), 1.95 - 4.4 * share + 0.24 * Math.sin(share * Math.PI * 3)];
  const share = link / (LINKS - 1);
  const [[x, z], [nextX, nextZ]] = [spot(share), spot(share + 0.01)];
  return { at: [x, 0.03, z], turn: Math.atan2(-(nextZ - z), nextX - x) };
}
